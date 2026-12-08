/**
 * How `discriminatedUnion` parses: it reads the key, runs only the option
 * the discriminant names and keeps the discriminant in the output, rejects
 * an unknown discriminant or a non-object, is pending only when the chosen
 * option is, and panics when the option's output can't be copied.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { Panicked, resume } from "@sekhmet/panic/outcome/mini";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, type Issues } from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import {
	InvalidType,
	InvalidValue,
	type SchemaIssue,
} from "@/src/issue/mini/core.ts";
import { discriminatedUnion } from "./discriminated-union.ts";
import { object } from "./object.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

/** A sync size schema accepting numbers, failing anything else. */
const size: Schema<unknown, number, "not a size"> = new Schema({
	parse: (input) => {
		return typeof input === "number" ? Ok(input) : Err("not a size");
	},
});

/** {@linkcode size}, settling a tick later. */
const laterSize: Schema<unknown, number, "not a size"> = new Schema({
	parse: (input) => {
		return Promise.resolve(
			typeof input === "number" ? Ok(input) : Err("not a size"),
		);
	},
});

/** A union of circles and squares, told apart by their `kind`. */
const shape = discriminatedUnion({
	key: "kind",
	options: {
		circle: object({ shape: { radius: size } }),
		square: object({ shape: { side: size } }),
	},
});

Deno.test("discriminatedUnion dispatches on the key and keeps the discriminant", () => {
	/** The circle's radius, kept in its output. */
	const RADIUS = 2;

	/** The square's side, kept in its output. */
	const SIDE = 3;

	// Given: a union of circles and squares

	// When: parsing one of each
	const circle = unwrap(
		parseSync(shape, { input: { kind: "circle", radius: RADIUS }, panics }),
	);
	const square = unwrap(
		parseSync(shape, { input: { kind: "square", side: SIDE }, panics }),
	);

	// Then: each is parsed by its option and carries its kind
	assertEquals(
		circle,
		{ radius: RADIUS, kind: "circle" },
		"a circle should be parsed by the circle option and keep its kind",
	);

	assertEquals(
		square,
		{ side: SIDE, kind: "square" },
		"a square should be parsed by the square option and keep its kind",
	);
});

Deno.test("discriminatedUnion reports the chosen option's issues", async () => {
	// Given: a union of circles and squares

	// When: parsing a circle with a bad radius
	const issues = unwrapErr(
		resume(
			await wait(
				parse(shape, { input: { kind: "circle", radius: "big" }, panics }),
			),
		),
	);

	// Then: the circle's issue is reported at its path
	assertEquals(
		entries(issues),
		[{ path: ["radius"], error: "not a size" }],
		"only the chosen option's issue should be reported, at its own path",
	);
});

Deno.test("discriminatedUnion rejects an unknown discriminant with InvalidValue at the key", async (t) => {
	/**
	 * Discriminants that name no option: an unknown string, a non-string, a
	 * missing key, and a key inherited from `Object.prototype`.
	 */
	const UNKNOWN_KINDS = ["star", 1, undefined, "toString"];

	for (const kind of UNKNOWN_KINDS) {
		await t.step(String(kind), async () => {
			// Given: a union of circles and squares

			// When: parsing an object whose kind names no option
			const issues = unwrapErr(
				resume(await wait(parse(shape, { input: { kind }, panics }))),
			);

			// Then: one InvalidValue issue at ["kind"] lists the options
			assertEquals(
				entries(issues),
				[
					{
						path: ["kind"],
						error: InvalidValue({
							input: kind,
							expected: ["circle", "square"],
						}),
					},
				],
				"a discriminant naming no option should fail with one InvalidValue at the key, listing the options",
			);
		});
	}
});

Deno.test("discriminatedUnion rejects non-objects with InvalidType at the root", async () => {
	// Given: a union of circles and squares

	// When: parsing null
	const issues = unwrapErr(
		resume(await wait(parse(shape, { input: null, panics }))),
	);

	// Then: one InvalidType issue is reported at the root
	assertEquals(
		entries(issues),
		[{ path: [], error: InvalidType({ input: null, expected: "object" }) }],
		"a non-object should fail with one InvalidType at the root",
	);
});

Deno.test("discriminatedUnion is pending when the chosen option is", async () => {
	/** A circle, which the async option parses. */
	const CIRCLE = { kind: "circle", radius: 1 } as const;

	// Given: a union whose circle option is async
	const later = discriminatedUnion({
		key: "kind",
		options: {
			circle: object({ shape: { radius: laterSize } }),
			square: object({ shape: { side: size } }),
		},
	});

	// When: parsing a square and a circle
	const squareKind = unionKinds(
		parse(later, { input: { kind: "square", side: 1 }, panics }),
	);
	const circleKind = unionKinds(parse(later, { input: CIRCLE, panics }));

	// Then: only the circle's parse is pending
	assertEquals(
		squareKind,
		"Resolved",
		"a value whose chosen option is sync should parse to a resolved vow",
	);

	assertEquals(
		circleKind,
		"Pending",
		"a value whose chosen option is async should parse to a pending vow",
	);

	assertEquals(
		unwrap(resume(await wait(parse(later, { input: CIRCLE, panics })))),
		CIRCLE,
		"the pending parse should still settle to the circle, kind kept",
	);
});

Deno.test("discriminatedUnion infers a union narrowed by its key", () => {
	// Given: a union of circles and squares

	// When: reading its types
	type Shape = Output<typeof shape>;

	// Then: each option's output carries its literal kind
	assertType<IsExact<Input<typeof shape>, unknown>>(true);
	assertType<
		IsExact<
			Shape,
			{ radius: number; kind: "circle" } | { side: number; kind: "square" }
		>
	>(true);
	assertType<
		IsExact<ErrorOf<typeof shape>, Issues<"not a size" | SchemaIssue>>
	>(true);
});

Deno.test("discriminatedUnion views its key and options, exactly as passed", () => {
	// Given: the shape union declared above

	// When: reading its view
	const { key, options } = shape;

	// Then: the key stays literal and each option keeps its own view
	assertEquals(key, "kind", "the view's key should be the key passed");

	assertStrictEquals(
		options.circle.shape.radius,
		size,
		"each option should keep its own view",
	);
	assertType<IsExact<typeof key, "kind">>(true);
	assertType<IsExact<typeof options.square.shape.side, typeof size>>(true);
	assertType<IsExact<Output<typeof options.square>, { side: number }>>(true);
});

Deno.test('a discriminatedUnion keyed "optional" is a required key of an object', () => {
	/** A value of the union, keyed by `optional`. */
	const YES = { optional: "yes" };

	// Given: a discriminated union whose view has key: "optional"
	const keyed = discriminatedUnion({
		key: "optional",
		options: { yes: object({ shape: {} }) },
	});

	// When: using it as a shape's value
	const holder = object({ shape: { value: keyed } });

	// Then: its key is required, not read as a field entry's
	assertType<IsExact<Output<typeof holder>, { value: { optional: "yes" } }>>(
		true,
	);

	assertEquals(
		unwrap(parseSync(holder, { input: { value: YES }, panics })),
		{ value: YES },
		"the object should parse the union as a required field",
	);
});

Deno.test("discriminatedUnion panics when its option's output can't be copied", async (t) => {
	// Given: an output that throws when its keys are read
	const bug = new Panic({ message: "ownKeys", cause: null });
	const trap = new Proxy(
		{},
		{
			ownKeys: () => {
				throw bug;
			},
		},
	);

	// Given: options giving it synchronously and asynchronously
	const now = new Schema({ parse: (_input: unknown) => Ok(trap) });
	const later = new Schema({
		parse: (_input: unknown) => Promise.resolve(Ok(trap)),
	});

	for (const [timing, option] of [
		["synchronous", now],
		["asynchronous", later],
	] as const) {
		await t.step(`${timing} option`, async () => {
			// Given: a recording panic runtime
			const recording = definePanicRuntime();
			const reported: unknown[] = [];
			recording.setHook(({ payload }) => reported.push(payload));

			// Given: a union whose one option gives that output
			const tagged = discriminatedUnion({ key: "k", options: { x: option } });

			// When: parsing
			const outcome = await wait(
				parse(tagged, { input: { k: "x" }, panics: recording }),
			);

			// Then: the parse settles as the panic, reported once
			assertEquals(
				outcome,
				Panicked(bug),
				"copying the option's output to add the discriminant should panic with what it threw",
			);

			assertEquals(reported, [bug], "the panic should be reported once");
		});
	}
});
