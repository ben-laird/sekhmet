/**
 * How `object` parses: each field at its path, the four ways a field can be
 * absent, the `unknownKeys` policies, sync and async timing, the input,
 * output and error types it infers, the shape it views, and a panic while
 * building its output.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, isOk, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { Panicked, resume } from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { wait } from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertFalse,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, type Issues } from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	map,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import { viewed } from "@/src/core/mini/view.ts";
import {
	InvalidType,
	type SchemaIssue,
	UnknownKey,
} from "@/src/issue/mini/core.ts";
import { nullable, optional } from "./modifiers.ts";
import { object, type UnknownKeys } from "./object.ts";

const panics = definePanicRuntime();

/** The error {@linkcode text} fails with. */
const NOT_TEXT = "not text";

/** The error {@linkcode count} and {@linkcode laterCount} fail with. */
const NOT_A_NUMBER = "not a number";

/** A sync schema of strings. */
const text: Schema<unknown, string, typeof NOT_TEXT> = new Schema({
	parse: (input) => {
		return typeof input === "string" ? Ok(input) : Err(NOT_TEXT);
	},
});

/** A sync schema of numbers. */
const count: Schema<unknown, number, typeof NOT_A_NUMBER> = new Schema({
	parse: (input) => {
		return typeof input === "number" ? Ok(input) : Err(NOT_A_NUMBER);
	},
});

/** An async schema of numbers. */
const laterCount: Schema<unknown, number, typeof NOT_A_NUMBER> = new Schema({
	parse: (input) => {
		return Promise.resolve(
			typeof input === "number" ? Ok(input) : Err(NOT_A_NUMBER),
		);
	},
});

Deno.test("object parses each field and strips undeclared keys", () => {
	/** A valid name. */
	const NAME = "Ada";

	/** A valid age. */
	const AGE = 36;

	// Given: an object schema with two fields
	const user = object({ shape: { name: text, age: count } });

	// When: parsing an object with an extra key
	const parsed = unwrap(
		parseSync(user, { input: { name: NAME, age: AGE, admin: true }, panics }),
	);

	// Then: the declared fields are kept and the extra key is dropped
	assertEquals(
		parsed,
		{ name: NAME, age: AGE },
		"the declared fields should be parsed and the undeclared key stripped",
	);
});

Deno.test("object reports every failing field at its path", async () => {
	// Given: an object schema with two fields
	const user = object({ shape: { name: text, age: count } });

	// When: parsing an object where both fields are wrong
	const found = unwrapErr(
		resume(await wait(parse(user, { input: { name: 1, age: "x" }, panics }))),
	);

	// Then: each failure is located under its key, in shape order
	assertEquals(
		entries(found),
		[
			{ path: ["name"], error: NOT_TEXT },
			{ path: ["age"], error: NOT_A_NUMBER },
		],
		"both failing fields should be reported, each at its key, in shape order",
	);
});

Deno.test("object flattens nested composites' issues into one path", async () => {
	// Given: a user with a nested address
	const user = object({
		shape: { address: object({ shape: { zip: text } }) },
	});

	// When: parsing a user whose nested zip is wrong
	const found = unwrapErr(
		resume(await wait(parse(user, { input: { address: { zip: 1 } }, panics }))),
	);

	// Then: the nested issue's path runs from the root
	assertEquals(
		entries(found),
		[{ path: ["address", "zip"], error: NOT_TEXT }],
		"a nested field's issue should be reported at its full path from the root",
	);
});

Deno.test("object rejects non-objects with InvalidType at the root", async (t) => {
	// Given: an object schema
	const user = object({ shape: { name: text } });

	for (const input of [null, [], "Ada", 1, undefined]) {
		await t.step(`${JSON.stringify(input) ?? "undefined"}`, async () => {
			// When: parsing a value that isn't a plain object
			const found = unwrapErr(
				resume(await wait(parse(user, { input, panics }))),
			);

			// Then: one InvalidType issue is reported at the root
			assertEquals(
				entries(found),
				[{ path: [], error: InvalidType({ input, expected: "object" }) }],
				"a value that isn't a plain object should fail once, with InvalidType at the root",
			);
		});
	}
});

/** The four ways a field can be absent, on one shape. */
function people<U extends UnknownKeys>(unknownKeys: U) {
	return object({
		shape: {
			name: text,
			middle: optional(text),
			nickname: { schema: text, key: "optional" },
			alias: { schema: optional(text), key: "optional" },
		},
		unknownKeys,
	});
}

Deno.test("each field kind handles a missing key and a key present as undefined", async (t) => {
	for (const unknownKeys of ["strip", "strict", "passthrough"] as const) {
		// Given: an object with each kind of field, under each unknown-keys policy
		const person = people(unknownKeys);
		const full = { name: "Ada", middle: "B", nickname: "A", alias: "L" };

		await t.step(
			`${unknownKeys}: a required key must be present and parse`,
			async () => {
				// When: the required key is missing, and when it is undefined
				const { name: _, ...withoutName } = full;
				const missing = unwrapErr(
					resume(await wait(parse(person, { input: withoutName, panics }))),
				);
				const blank = unwrapErr(
					resume(
						await wait(
							parse(person, { input: { ...full, name: undefined }, panics }),
						),
					),
				);

				// Then: both fail with the schema's issue at the key
				assertEquals(
					entries(missing),
					[{ path: ["name"], error: NOT_TEXT }],
					"a missing required key should fail with its schema's issue at the key",
				);

				assertEquals(
					entries(blank),
					[{ path: ["name"], error: NOT_TEXT }],
					"a required key present as undefined should fail with its schema's issue at the key",
				);
			},
		);

		await t.step(
			`${unknownKeys}: a value-optional key must be present`,
			async () => {
				// When: the .optional() field's key is missing, and when it is undefined
				const { middle: _, ...withoutMiddle } = full;
				const missing = unwrapErr(
					resume(await wait(parse(person, { input: withoutMiddle, panics }))),
				);
				const blank = unwrap(
					parseSync(person, { input: { ...full, middle: undefined }, panics }),
				);

				// Then: missing fails with the inner schema's issue; undefined is kept
				assertEquals(
					entries(missing),
					[{ path: ["middle"], error: NOT_TEXT }],
					"a missing value-optional key should fail with the inner schema's issue at the key",
				);

				assertEquals(
					blank.middle,
					undefined,
					"a value-optional key present as undefined should parse as undefined",
				);

				assert(
					Object.hasOwn(blank, "middle"),
					"a value-optional key present as undefined should stay in the output",
				);
			},
		);

		await t.step(
			`${unknownKeys}: a key-optional key may be missing, not undefined`,
			async () => {
				// When: the key-optional field's key is missing, and when it is undefined
				const { nickname: _, ...withoutNickname } = full;
				const missing = unwrap(
					parseSync(person, { input: withoutNickname, panics }),
				);
				const blank = unwrapErr(
					resume(
						await wait(
							parse(person, {
								input: { ...full, nickname: undefined },
								panics,
							}),
						),
					),
				);

				// Then: missing is left out of the output; undefined fails at the key
				assertFalse(
					Object.hasOwn(missing, "nickname"),
					"a missing key-optional key should be left out of the output",
				);

				assertEquals(
					entries(blank),
					[{ path: ["nickname"], error: NOT_TEXT }],
					"a key-optional key present as undefined should fail with its schema's issue at the key",
				);
			},
		);

		await t.step(
			`${unknownKeys}: a key- and value-optional key may be either`,
			() => {
				// When: the doubly optional field's key is missing, and when it is undefined
				const { alias: _, ...withoutAlias } = full;
				const missing = unwrap(
					parseSync(person, { input: withoutAlias, panics }),
				);
				const blank = unwrap(
					parseSync(person, { input: { ...full, alias: undefined }, panics }),
				);

				// Then: missing is left out, and undefined is kept as given
				assertFalse(
					Object.hasOwn(missing, "alias"),
					"a missing doubly optional key should be left out of the output",
				);

				assert(
					Object.hasOwn(blank, "alias"),
					"a doubly optional key present as undefined should stay in the output",
				);

				assertEquals(
					blank.alias,
					undefined,
					"a doubly optional key present as undefined should parse as undefined",
				);
			},
		);
	}
});

Deno.test('an explicit key: "required" entry is the same as a bare schema', async () => {
	// Given: the same field written as a schema and as a required entry
	const bare = object({ shape: { name: text } });
	const entry = object({ shape: { name: { schema: text, key: "required" } } });

	// When: parsing a valid value and a missing key with each

	// Then: both give the same results and the same types
	assertEquals(
		parseSync(entry, { input: { name: "Ada" }, panics }),
		parseSync(bare, { input: { name: "Ada" }, panics }),
		"a required entry should parse a valid value as the bare schema does",
	);

	assertEquals(
		entries(unwrapErr(resume(await wait(parse(entry, { input: {}, panics }))))),
		entries(unwrapErr(resume(await wait(parse(bare, { input: {}, panics }))))),
		"a required entry should fail a missing key as the bare schema does",
	);

	assertType<IsExact<Output<typeof entry>, Output<typeof bare>>>(true);
});

Deno.test("a missing required key is checked without its .optional(), through .nullable()", async () => {
	// Given: a required field that accepts undefined and null
	const user = object({ shape: { middle: nullable(optional(text)) } });

	// When: the key is missing, and when it is null
	const missing = unwrapErr(
		resume(await wait(parse(user, { input: {}, panics }))),
	);
	const nulled = unwrap(parseSync(user, { input: { middle: null }, panics }));

	// Then: the missing key reports the inner issue, and null still passes
	assertEquals(
		entries(missing),
		[{ path: ["middle"], error: NOT_TEXT }],
		"a missing key should be checked by the schema inside .optional(), seen through .nullable()",
	);

	assertEquals(
		nulled,
		{ middle: null },
		"a key present as null should still pass",
	);
});

Deno.test("a required field whose own schema accepts undefined passes a missing key", () => {
	// Given: a required field whose schema itself (not .optional()) accepts undefined
	const anything: Schema<unknown, unknown, never> = new Schema({
		parse: (input) => {
			return Ok(input);
		},
	});
	const box = object({ shape: { content: anything } });

	// When: the key is missing
	const parsed = unwrap(parseSync(box, { input: {}, panics }));

	// Then: it parses as undefined, and the output has the key, as its type says
	assertEquals(
		parsed,
		{ content: undefined },
		"a missing key should be parsed as undefined by a schema that accepts it",
	);

	assert(
		Object.hasOwn(parsed, "content"),
		"a required key should be in the output, even when the input lacked it",
	);
});

Deno.test('unknownKeys: "strict" reports each undeclared key as UnknownKey after field issues', async () => {
	// Given: a strict object schema
	const user = object({ shape: { name: text }, unknownKeys: "strict" });

	// When: parsing an object with a bad field and two extra keys
	const found = unwrapErr(
		resume(
			await wait(
				parse(user, { input: { name: 1, admin: true, role: "root" }, panics }),
			),
		),
	);

	// Then: the field issue comes first, then one UnknownKey per extra key
	assertEquals(
		entries(found),
		[
			{ path: ["name"], error: NOT_TEXT },
			{ path: ["admin"], error: UnknownKey({ key: "admin", input: true }) },
			{ path: ["role"], error: UnknownKey({ key: "role", input: "root" }) },
		],
		"a strict object should report the field issue first, then an UnknownKey at each extra key, in input order",
	);
});

Deno.test('unknownKeys: "passthrough" copies undeclared keys, "strip" drops them', () => {
	/** A valid name. */
	const NAME = "Ada";

	// Given: the same shape, passing through and stripping undeclared keys
	const shape = { name: text };
	const loose = object({ shape, unknownKeys: "passthrough" });
	const lenient = object({ shape, unknownKeys: "strip" });

	// When: parsing an object with an extra key
	const input = { name: NAME, admin: true };

	// Then: passthrough keeps it, strip drops it
	assertEquals(
		unwrap(parseSync(loose, { input, panics })),
		input,
		"passthrough should copy the undeclared key into the output",
	);

	assertEquals(
		unwrap(parseSync(lenient, { input, panics })),
		{ name: NAME },
		"strip should drop the undeclared key from the output",
	);
});

Deno.test("passthrough can't set the output's prototype through __proto__", () => {
	// Given: a passthrough object and an input with an own __proto__ key
	const loose = object({ shape: {}, unknownKeys: "passthrough" });
	// JSON.parse makes __proto__ an own key, where a literal would set the prototype
	const input = JSON.parse('{"__proto__": {"polluted": true}}');

	// When: parsing it
	const parsed = unwrap(parseSync(loose, { input, panics }));

	// Then: __proto__ is an own data property; the prototype is untouched
	assertEquals(
		Object.getPrototypeOf(parsed),
		Object.prototype,
		"copying an own __proto__ key should leave the output's prototype untouched",
	);

	assertEquals(
		Object.hasOwn(parsed, "__proto__"),
		true,
		"an own __proto__ key should be copied as an own data property",
	);
});

Deno.test("object stays resolved when every field is resolved, and is pending otherwise", async () => {
	/** A valid user, for both objects. */
	const USER = { name: "Ada", age: 36 };

	// Given: a sync object and one mixing sync and async fields
	const now = object({ shape: { name: text, age: count } });
	const mixed = object({ shape: { name: text, age: laterCount } });

	// When: parsing with each
	const nowKind = unionKinds(parse(now, { input: USER, panics }));
	const mixedKind = unionKinds(parse(mixed, { input: USER, panics }));

	// Then: only the mixed object is pending, and it still parses
	assertEquals(
		nowKind,
		"Resolved",
		"an object of sync fields should settle at once",
	);

	assertEquals(
		mixedKind,
		"Pending",
		"an object with an async field should be pending",
	);

	assertEquals(
		unwrap(resume(await wait(parse(mixed, { input: USER, panics })))),
		USER,
		"an object with an async field should still parse once it settles",
	);
});

Deno.test("an async object still collects every issue", async () => {
	// Given: an object mixing sync and async fields
	const mixed = object({ shape: { name: text, age: laterCount } });

	// When: parsing an input where both fields fail
	const found = unwrapErr(
		resume(await wait(parse(mixed, { input: { name: 1, age: "x" }, panics }))),
	);

	// Then: both issues are reported, in shape order
	assertEquals(
		entries(found),
		[
			{ path: ["name"], error: NOT_TEXT },
			{ path: ["age"], error: NOT_A_NUMBER },
		],
		"an async object should report the sync and the async field's issues, in shape order",
	);
});

Deno.test("parseSync reports UnexpectedAsyncParse for an object with an async field", () => {
	// Given: an object mixing sync and async fields
	const mixed = object({ shape: { name: text, age: laterCount } });

	// When: parsing it synchronously
	const error = unwrapErr(
		parseSync(mixed, { input: { name: "Ada", age: 36 }, panics }),
	);

	// Then: the parse is reported as unexpectedly async
	assertEquals(
		unionKinds(error),
		"UnexpectedAsyncParse",
		"parseSync should fail an object with an async field as UnexpectedAsyncParse",
	);
});

Deno.test("object infers its input, output and error types", () => {
	// Given: an object with required, optional and nested fields
	const user = object({
		shape: {
			name: text,
			nickname: optional(text),
			address: object({ shape: { zip: count } }),
		},
	});
	const typed = object({
		shape: { id: new Schema({ parse: (input: string) => Ok(input.length) }) },
	});
	const loose = object({ shape: { name: text }, unknownKeys: "passthrough" });
	const strict = object({ shape: { name: text }, unknownKeys: "strict" });

	// When: reading its types
	type In = Input<typeof user>;
	type Out = Output<typeof user>;
	type Error = ErrorOf<typeof user>;

	// Then: the output maps the fields (.optional() keeps its key required),
	// and the error flattens every field's error with SchemaIssue
	assertType<IsExact<In, unknown>>(true);
	assertType<
		IsExact<
			Out,
			{ name: string; address: { zip: number }; nickname: string | undefined }
		>
	>(true);
	assertType<
		IsExact<Error, Issues<typeof NOT_TEXT | typeof NOT_A_NUMBER | SchemaIssue>>
	>(true);
	assertType<IsExact<Input<typeof typed>, { id: string }>>(true);

	// Then: passthrough keeps undeclared keys in the output type; strict doesn't
	assertType<
		IsExact<Output<typeof loose>, { [key: string]: unknown; name: string }>
	>(true);
	assertType<IsExact<Output<typeof strict>, { name: string }>>(true);
});

Deno.test("each field kind has exact input and output types", () => {
	// Given: one field of each kind, with a typed input so the input type shows
	const typedText = new Schema({ parse: (input: string) => Ok(input) });
	const person = object({
		shape: {
			name: typedText,
			middle: optional(typedText),
			nickname: { schema: typedText, key: "optional" },
			alias: { schema: optional(typedText), key: "optional" },
		},
	});
	const loose = people("passthrough");

	// When: reading its input and output types
	type In = Input<typeof person>;
	type Out = Output<typeof person>;

	// Then: under exactOptionalPropertyTypes, a key-optional field's key is
	// optional without undefined, and .optional() adds undefined to the value
	type Exact = {
		name: string;
		middle: string | undefined;
		nickname?: string;
		alias?: string | undefined;
	};
	assertType<IsExact<In, Exact>>(true);
	assertType<IsExact<Out, Exact>>(true);

	// Then: passthrough keeps the same field types, plus undeclared keys
	assertType<IsExact<Output<typeof loose>, Exact & { [key: string]: unknown }>>(
		true,
	);
});

Deno.test("a viewed schema with a `key` of its own is a required key, not a field entry", () => {
	/** A valid value for the field. */
	const VALUE = "a";

	// Given: a schema whose view has `key: "optional"`, as a
	// discriminatedUnion keyed "optional" has
	const keyed = viewed({
		init: { run: getStructParams(text).run },
		view: { key: "optional" },
	});

	// When: using it as a shape's value
	const holder = object({ shape: { value: keyed } });

	// Then: the key is required, in the type and at parse time
	assertType<IsExact<Output<typeof holder>, { value: string }>>(true);

	assertFalse(
		isOk(parseSync(holder, { input: {}, panics })),
		"a missing key should fail, since a view's own key doesn't make it a field entry",
	);

	assertEquals(
		unwrap(parseSync(holder, { input: { value: VALUE }, panics })),
		{ value: VALUE },
		"a present key should parse with the viewed schema",
	);
});

Deno.test("object views its shape: all four field kinds keep their exact types", () => {
	// Given: a shape with each field kind
	const typedText = new Schema({ parse: (input: string) => Ok(input) });
	const middle = optional(typedText);
	const alias = optional(typedText);

	// When: building the object
	const person = object({
		shape: {
			name: typedText,
			middle,
			nickname: { schema: typedText, key: "optional" },
			alias: { schema: alias, key: "optional" },
		},
	});

	// Then: .shape is the shape passed, its field entries stay literal, and
	// the output is unchanged
	assertStrictEquals(
		person.shape.name,
		typedText,
		"a bare field should be viewed as the very schema passed",
	);

	assertStrictEquals(
		person.shape.middle.inner,
		typedText,
		"an optional field's view should reach the schema it wraps",
	);

	assertStrictEquals(
		person.shape.nickname.schema,
		typedText,
		"a field entry should be viewed as passed, with its schema",
	);

	assertStrictEquals(
		person.shape.alias.schema.inner,
		typedText,
		"an entry over an optional should reach the schema the optional wraps",
	);

	assertType<IsExact<typeof person.shape.nickname.key, "optional">>(true);
	assertType<IsExact<typeof person.shape.alias.schema, typeof alias>>(true);
	assertType<
		IsExact<
			Output<typeof person>,
			{
				name: string;
				middle: string | undefined;
				nickname?: string;
				alias?: string | undefined;
			}
		>
	>(true);
});

Deno.test("a view can't be forged, nor survive a transform in its type", () => {
	// Given: a plain schema, and an object with a view
	const plain = new Schema({ parse: (input: unknown) => Ok(input) });
	const user = object({ shape: { name: text } });

	// When: typing the plain schema as the object, and mapping the object
	// @ts-expect-error a plain Schema has no view
	const forged: typeof user = plain;
	const mapped = map(user, (value) => value.name);

	// Then: only the real view type-checks, and map's result has no shape
	assertEquals(
		forged.shape,
		undefined,
		"a plain schema forced into an object's type should have no shape at runtime",
	);

	assertEquals(
		// @ts-expect-error map's result is a transform: its own view is inner
		mapped.shape,
		undefined,
		"a mapped object should have no shape",
	);

	assertStrictEquals(
		user.shape.name,
		text,
		"the real object should view its field schema",
	);
});

Deno.test("object panics when building its output reads a throwing value", async (t) => {
	// Given: a panic to throw, and a sync and an async field that accept anything
	const bug = new Panic({ message: "getter", cause: null });
	const later = new Schema({
		parse: (input: unknown) => Promise.resolve(Ok(input)),
	});
	const now = new Schema({ parse: (input: unknown) => Ok(input) });

	/** An input whose undeclared key `b` throws when read. */
	const trap = (): Record<string, unknown> => {
		const input: Record<string, unknown> = { a: 1 };
		Object.defineProperty(input, "b", {
			enumerable: true,
			get: () => {
				throw bug;
			},
		});
		return input;
	};

	for (const [timing, field] of [
		["synchronous", now],
		["asynchronous", later],
	] as const) {
		await t.step(`${timing} field`, async () => {
			// Given: a passthrough object, under a recording runtime
			const recording = definePanicRuntime();
			const reported: unknown[] = [];
			recording.setHook(({ payload }) => reported.push(payload));
			const loose = object({ shape: { a: field }, unknownKeys: "passthrough" });

			// When: parsing an input whose kept key throws when read
			const outcome = await wait(
				parse(loose, { input: trap(), panics: recording }),
			);

			// Then: the parse settles as the panic, reported once
			assertEquals(
				outcome,
				Panicked(bug),
				"a throwing undeclared key should settle the parse as a panic of what it threw",
			);

			assertEquals(reported, [bug], "the runtime should report the panic once");
		});
	}
});
