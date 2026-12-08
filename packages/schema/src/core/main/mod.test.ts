/**
 * How the main, method-chaining `Schema` behaves: what parsing hands out (a
 * main `Vow` of a main `Outcome`, a main `Result`), the methods it adds to
 * mini and the `.with` algebra namespace, the views its modifiers and
 * transforms keep, and the variance of its type parameters.
 */

import { None, Option, Some } from "@sekhmet/enum/option";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import * as outcome from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type Branded, brand } from "@/src/algebra/main/mod.ts";
import { object, union } from "@/src/composites/main/mod.ts";
import * as mini from "@/src/core/mini/mod.ts";
import { formatIssue, isSchemaIssue, TooSmall } from "@/src/issue/main/mod.ts";
import type * as issueMini from "@/src/issue/mini/mod.ts";
import {
	custom,
	customData,
	nodeKind,
	nodeOf,
	OpaqueNode,
} from "@/src/node/main/mod.ts";
import { boolean, number, string } from "@/src/primitives/main/mod.ts";
import { ParseError } from "../../parse-sync-error/main/mod.ts";
import {
	annotation,
	annotationKey,
	type ErrorOf,
	entries,
	type Input,
	type Issues,
	type MainSchemaMember,
	type Output,
	Schema,
	SchemaWith,
} from "./mod.ts";

const panics = definePanicRuntime();

Deno.test("parse hands out a main Vow of a main Outcome, so it chains", async () => {
	/** The input both schemas parse. */
	const NAME = "Ada";

	// Given: a sync schema and an async one
	const now = string();
	const later = string().andThen((s) => Promise.resolve(Ok(s.length)));

	// When: each parses
	const settled = now.parse({ input: NAME, panics });
	const pending = later.parse({ input: NAME, panics });

	// Then: both vows are main, read with methods, and settle to main Outcomes
	assertInstanceOf(settled, Vow, "a sync parse should hand out a main Vow");

	assertInstanceOf(pending, Vow, "an async parse should hand out a main Vow");
	const parsed = settled.poll().expectReady("a sync parse settles at once");

	assertInstanceOf(
		parsed,
		outcome.Outcome,
		"a sync parse should settle to a main Outcome",
	);

	assertEquals(
		parsed,
		outcome.Ok(Ok(NAME)),
		"the string schema should parse its input unchanged",
	);

	assertInstanceOf(
		parsed.unwrap(),
		Result,
		"the Outcome should hold a main Result",
	);

	assertEquals(
		await pending.wait(),
		outcome.Ok(Ok(NAME.length)),
		"the async andThen should settle to the input's length",
	);
});

Deno.test("annotation and customData hand out main Options, read with methods", () => {
	/** The label the schema is annotated with. */
	const LABEL = "Full name";

	/** The data the custom node carries. */
	const CURRENCY = "EUR";

	// Given: a schema annotated with a label, and a custom node of a kind
	const label = annotationKey<string>({ name: "label" });
	const name = string().annotate([label(LABEL)]);
	const money = nodeKind<string>({ name: "money" });
	const node = custom({ kind: money, data: CURRENCY });

	// When: reading the label and the node's data, and each from where it is absent
	const found = annotation({ schema: name, key: label });
	const missing = annotation({ schema: string(), key: label });
	const data = customData({ node, kind: money });
	const other = customData({ node: OpaqueNode(), kind: money });

	// Then: each is a main Option, equal to the main constructors
	assertInstanceOf(found, Option, "a found annotation should be a main Option");

	assertInstanceOf(
		missing,
		Option,
		"a missing annotation should be a main Option",
	);

	assertInstanceOf(data, Option, "found custom data should be a main Option");

	assertInstanceOf(
		other,
		Option,
		"custom data of another node should be a main Option",
	);

	assertEquals(
		found,
		Some(LABEL),
		"the annotated schema should carry its label",
	);

	assertEquals(
		missing.unwrapOr("name"),
		"name",
		"a schema never annotated should have no label, so the fallback applies",
	);

	assertEquals(
		data,
		Some(CURRENCY),
		"a custom node of the kind should carry its data",
	);

	assertEquals(
		other,
		None(),
		"an opaque node should have no data of the custom kind",
	);
});

Deno.test("variance holds with views, checked narrowing-first (#31 was order-dependent)", () => {
	// Given: schemas and namespaces with narrow and wide outputs, some with views
	const narrowUser = object({
		shape: {
			name: new Schema({ parse: (_: unknown) => Ok<"a", never>("a") }),
		},
	});
	const wideUser = object({ shape: { name: string() } });

	// When: narrowing first, before any widening is checked
	// @ts-expect-error a string output is not an "a" output
	const narrowWith: SchemaWith<unknown, "a", never> = string().with;
	// @ts-expect-error a string output is not an "a" output
	const narrowSchema: Schema<unknown, "a", issueMini.SchemaIssue> = string();
	// @ts-expect-error a wide object's view is not a narrow one's
	const narrowView: typeof narrowUser = wideUser;
	// @ts-expect-error the namespace's Self is the receiver: a wide one isn't narrow
	const narrowSelf: SchemaWith<
		unknown,
		{ name: "a" },
		Issues<issueMini.SchemaIssue>,
		typeof narrowUser
	> = wideUser.with;

	// Then: only widening type-checks, for outputs, errors, views and Self
	const narrowText = new Schema({ parse: (_: unknown) => Ok<"a", never>("a") });
	const wideSchema: Schema<unknown, string, unknown> = narrowText;
	const wideView: Schema<unknown, { name: string }, unknown> & {
		readonly shape: { readonly name: Schema<unknown, string, unknown> };
	} = narrowUser;
	const wideSelf: SchemaWith<unknown, { name: string }, unknown> =
		narrowUser.with;

	assertInstanceOf(
		narrowWith,
		SchemaWith,
		"a .with namespace should be a SchemaWith",
	);

	assertInstanceOf(narrowSchema, Schema, "string() should be a main Schema");

	assertInstanceOf(narrowView, Schema, "an object should be a main Schema");

	assertInstanceOf(
		narrowSelf,
		SchemaWith,
		"an object's .with namespace should be a SchemaWith",
	);

	assertInstanceOf(wideSchema, Schema, "a widened schema should stay main");

	assertInstanceOf(wideView, Schema, "a widened object should stay main");

	assertInstanceOf(
		wideSelf,
		SchemaWith,
		"a widened namespace should stay a SchemaWith",
	);
});

Deno.test("a main Schema is covariant in its output and error at once, in both orders", () => {
	// Given: a schema with a narrow output and error, and one with wide ones
	const narrow = new Schema({
		parse: (input: unknown) => {
			if (input === "a") return Ok<"a", "x">("a");

			return Err<"a", "x">("x");
		},
	});
	const wide = new Schema({
		parse: (input: unknown) => {
			if (typeof input === "string") return Ok<string, string>(input);

			return Err<string, string>("not a string");
		},
	});

	// When: narrowing first, then widening both, then narrowing again
	// @ts-expect-error a string output and error are not "a" and "x"
	const narrowedFirst: Schema<unknown, "a", "x"> = wide;
	const widened: Schema<unknown, string, string> = narrow;
	// @ts-expect-error a string output is not an "a" output
	const narrowedOutput: Schema<unknown, "a", string> = wide;
	// @ts-expect-error a string error is not an "x" error
	const narrowedError: Schema<unknown, string, "x"> = wide;

	// Then: inference is exact, widening both at once is accepted (filter's
	// error adds to the schema's, so nothing takes O and E together), and
	// narrowing either is rejected
	assertType<IsExact<Output<typeof narrow>, "a">>(true);
	assertType<IsExact<ErrorOf<typeof narrow>, "x">>(true);

	assertInstanceOf(
		narrowedFirst,
		Schema,
		"a narrowed schema should still be the main Schema it was",
	);

	assertInstanceOf(widened, Schema, "a widened schema should stay main");

	assertInstanceOf(
		narrowedOutput,
		Schema,
		"a schema narrowed in its output should still be main",
	);

	assertInstanceOf(
		narrowedError,
		Schema,
		"a schema narrowed in its error should still be main",
	);
});

Deno.test("filter's error adds to the schema's, as andThen's does", () => {
	/** The schema's own error. */
	const NOT_TEXT = "x";

	/** The filter's error. */
	const EMPTY = "empty";

	// Given: a schema failing with its own error
	const text = new Schema({
		parse: (input: unknown) => {
			if (typeof input === "string") return Ok<string, typeof NOT_TEXT>(input);

			return Err<string, typeof NOT_TEXT>(NOT_TEXT);
		},
	});

	// When: filtering it with a check that fails with another
	const nonEmpty = text.filter({
		error: (): typeof EMPTY => EMPTY,
		predicate: (value): value is string => value !== "",
	});

	// Then: it fails with either error
	assertType<IsExact<ErrorOf<typeof nonEmpty>, "x" | "empty">>(true);

	assertEquals(
		nonEmpty.parseSync({ input: "", panics }),
		Err(ParseError(EMPTY)),
		"an empty string should pass the schema and fail the filter",
	);

	assertEquals(
		nonEmpty.parseSync({ input: 1, panics }),
		Err(ParseError(NOT_TEXT)),
		"a non-string should fail the schema before the filter runs",
	);
	// @ts-expect-error its error is not only the schema's own
	const narrowed: Schema<unknown, string, "x"> = nonEmpty;

	assertInstanceOf(narrowed, Schema, "a filtered schema should be main");
});

Deno.test("a main Schema is covariant in its error, checked in both orders", () => {
	// Given: schemas failing with a narrow and a wide error
	const narrow = new Schema({ parse: (_: unknown) => Err<never, "x">("x") });
	const wide = new Schema({ parse: (_: unknown) => Err<never, string>("x") });

	// When: narrowing first, then widening, then narrowing again
	// @ts-expect-error a string error is not an "x" error
	const narrowedFirst: Schema<unknown, never, "x"> = wide;
	const widened: Schema<unknown, never, string> = narrow;
	const widenedWith: SchemaWith<unknown, never, string> = narrow.with;
	// @ts-expect-error a string error is not an "x" error
	const narrowedAfter: Schema<unknown, never, "x"> = wide;

	// Then: widening is accepted (orElse and mapErr only ever receive a
	// narrower error), and narrowing is rejected either way round
	assertInstanceOf(
		narrowedFirst,
		Schema,
		"a narrowed schema should still be the main Schema it was",
	);

	assertInstanceOf(widened, Schema, "a widened schema should stay main");

	assertInstanceOf(
		widenedWith,
		SchemaWith,
		"a widened namespace should stay a SchemaWith",
	);

	assertInstanceOf(
		narrowedAfter,
		Schema,
		"a schema narrowed after widening should still be main",
	);
});

Deno.test("MainSchemaMember names exactly the members main adds to mini", () => {
	// Given: the main and mini Schema types
	type Added = Exclude<
		keyof Schema<unknown, unknown, unknown>,
		keyof mini.Schema<unknown, unknown, unknown>
	>;

	// When: comparing what main adds with the names a view reserves

	// Then: they are the same, so a view can shadow no main member
	assertType<IsExact<Added, MainSchemaMember>>(true);
});

Deno.test("Schema.fromMiniView copies a view onto a main Schema, from mini or main", () => {
	/** The mini schema's view. */
	const MINI_LABEL = "text";

	/** The main schema's view. */
	const MAIN_LABEL = "main";

	// Given: a mini and a main schema, each with a view
	const text = mini.viewed({
		init: { parse: (input: string) => Ok(input) },
		view: { label: MINI_LABEL },
	});
	const main = Object.assign(
		new Schema({ parse: (input: string) => Ok(input) }),
		{ label: MAIN_LABEL },
	);

	// When: viewing each as main
	const fromMini = Schema.fromMiniView(text);
	const fromMain = Schema.fromMiniView(main);

	// Then: each is a new main Schema over the same params, with the view
	assertEquals(
		fromMini.label,
		MINI_LABEL,
		"the mini schema's view should be copied on",
	);

	assertEquals(
		fromMain.label,
		MAIN_LABEL,
		"the main schema's view should be copied on",
	);

	assertEquals(
		fromMini.parseSync({ input: "a", panics }),
		Ok("a"),
		"the copy should parse with the mini schema's parser",
	);

	assertEquals(
		fromMain === main,
		false,
		"a main receiver should be copied, not returned as is",
	);

	assertInstanceOf(fromMini, Schema, "a mini receiver's copy should be main");

	assertInstanceOf(fromMain, Schema, "a main receiver's copy should be main");
});

Deno.test("Schema.fromMiniView panics on a subclass, which the copy would lose", () => {
	/** The code of the issue fromMiniView's panic carries. */
	const SUBCLASS_VIEW = "schema/SubclassView";

	/** That issue's message, which names no runtime value. */
	const SUBCLASS_VIEW_MESSAGE =
		"Schema.fromMiniView needs a mini or main Schema, not an instance of a subclass.";

	// Given: an instance of a subclass of the mini Schema
	class Tagged extends mini.Schema<string, string, never> {}
	const tagged = new Tagged({ parse: (input: string) => Ok(input) });

	// When: viewing it as main

	// Then: it panics, naming the subclass as the problem
	const thrown = assertThrows(
		() => Schema.fromMiniView(tagged),
		Panic,
		"subclass",
		"a subclass instance should panic, since its copy would lose its prototype",
	);

	assertEquals(
		thrown.name,
		`Panic (${SUBCLASS_VIEW})`,
		"the panic's name should be the issue's code",
	);

	// Then: its cause is an issue holding the instance
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		{ code: cause.code(), message: cause.message(), value: cause.value() },
		{
			code: SUBCLASS_VIEW,
			message: SUBCLASS_VIEW_MESSAGE,
			value: { schema: tagged },
		},
		"the issue should say a subclass can't be viewed, holding the instance",
	);
});

/** The error {@linkcode digits} fails with. */
const NOT_DIGITS = "not digits";

/** A schema of digit strings, parsed to the number they spell. */
const digits = new Schema({
	parse: (input: string) => {
		return /^\d+$/.test(input) ? Ok(Number(input)) : Err(NOT_DIGITS);
	},
});

Deno.test("parseSync returns enum's main Result, so its methods chain", () => {
	/** What a failed parse's chain falls back to. */
	const FALLBACK = 0;

	// Given: a schema that accepts digit strings

	// When: parsing a valid and an invalid input and chaining Result methods
	const parsed = digits.parseSync({ input: "21", panics });
	const doubled = parsed.map((n) => n * 2).unwrapOr(FALLBACK);
	const fallback = digits
		.parseSync({ input: "abc", panics })
		.map((n) => n * 2)
		.unwrapOr(FALLBACK);
	// {}

	// Then: the result is a main Result and each chain ran to its end
	assertInstanceOf(parsed, Result, "parseSync should hand out a main Result");

	assertEquals(doubled, 42, "a valid parse's chain should double its number");

	assertEquals(
		fallback,
		FALLBACK,
		"an invalid parse's chain should skip map and fall back",
	);
});

Deno.test("Schema has exactly the modifier, transform and parsing methods", () => {
	// Given: the main Schema's prototype
	const methods = Object.getOwnPropertyNames(Schema.prototype)
		.filter((name) => name !== "constructor")
		.sort();
	// {}

	// When: listing its own methods

	// Then: they are the shape modifiers, the transforms, the parsers and the
	// algebra namespace's getter, only
	assertEquals(
		methods,
		[
			"andThen",
			"annotate",
			"array",
			"filter",
			"inspect",
			"inspectErr",
			"map",
			"mapErr",
			"nullable",
			"optional",
			"orElse",
			"parse",
			"parseSync",
			"pipe",
			"preprocess",
			"with",
		],
		"main Schema should add exactly the modifiers, transforms, parsers and .with",
	);
});

Deno.test("SchemaWith has exactly the algebra methods", () => {
	// Given: the algebra namespace's prototype
	const methods = Object.getOwnPropertyNames(SchemaWith.prototype)
		.filter((name) => name !== "constructor")
		.sort();
	// {}

	// When: listing its own methods

	// Then: they are or, brand and readonly, only
	assertEquals(
		methods,
		["brand", "or", "readonly"],
		"SchemaWith should have exactly the algebra's or, brand and readonly",
	);
});

Deno.test("union([a, b]).with.or(c) is union([a, b, c])", async () => {
	// Given: a main union extended with .with.or, and the flat union
	const [a, b, c] = [string(), number(), boolean()];
	const extended = union([a, b]).with.or(c);
	const flat = union([a, b, c]);

	// When: both reject a value
	const extendedFailure = await extended.parse({ input: null, panics }).wait();
	const flatFailure = await flat.parse({ input: null, panics }).wait();

	// Then: they fail alike (one InvalidUnion of three branches) and record
	// the same node
	assertEquals(
		extendedFailure.resume().unwrapErr(),
		flatFailure.resume().unwrapErr(),
		"the extended union should fail with the flat union's issues",
	);

	assertEquals(
		nodeOf(extended),
		nodeOf(flat),
		"the extended union should record the flat union's node",
	);
});

Deno.test(".with's methods return main Schemas that keep chaining", async () => {
	/** The index of the failing element. */
	const FAILING_INDEX = 0;

	// Given: a chain through each algebra method
	const id = string()
		.with.or(number())
		.with.or(boolean())
		.map(String)
		.with.brand("Id")
		.array()
		.with.readonly();
	// {}

	// When: parsing a valid list and an invalid one
	const parsed = id.parseSync({ input: ["a", 1, true], panics }).unwrap();
	const invalid = await id.parse({ input: [null], panics }).wait();
	const found = invalid.resume().unwrapErr();

	// Then: each step returned a main Schema, the output is a frozen array of
	// branded ids, and a failing element is reported at its index
	assertInstanceOf(
		string().with,
		SchemaWith,
		".with should be a SchemaWith namespace",
	);

	assertInstanceOf(id, Schema, "the whole chain should end in a main Schema");

	assertEquals<readonly string[]>(
		parsed,
		["a", "1", "true"],
		"each element should match a branch and be mapped to a string",
	);

	assertEquals(
		Object.isFrozen(parsed),
		true,
		".with.readonly should freeze the parsed array",
	);
	const [{ path, error }] = entries(found);

	assertEquals(
		path,
		[FAILING_INDEX],
		"the failing element should be reported at its index",
	);

	assertEquals(
		isSchemaIssue(error) && formatIssue(error),
		"Invalid input: no union branch matched",
		"a null element should match no branch of the union",
	);
	assertType<IsExact<Output<typeof id>, readonly Branded<string, "Id">[]>>(
		true,
	);
});

Deno.test(".with.or infers the right schema's types", () => {
	// Given: schemas with typed inputs
	const left = new Schema({ parse: (input: { a: string }) => Ok(input.a) });
	const right = new Schema({ parse: (input: { b: number }) => Ok(input.b) });

	// When: or-ing them through the namespace
	const either = left.with.or(right);

	// Then: the input intersects, the output unions, the error is a union's
	assertType<IsExact<Input<typeof either>, { a: string } & { b: number }>>(
		true,
	);
	assertType<IsExact<Output<typeof either>, string | number>>(true);
	assertType<IsExact<ErrorOf<typeof either>, Issues<issueMini.SchemaIssue>>>(
		true,
	);
});

Deno.test("SchemaWith is covariant in its output, like the Schema it holds", () => {
	// Given: a namespace of a schema with a narrow output
	const narrow: SchemaWith<unknown, "a", never> = new Schema({
		parse: (_: unknown) => {
			return Ok("a" as const);
		},
	}).with;

	// When: widening it, and narrowing a wide one
	const wide: SchemaWith<unknown, string, unknown> = narrow;
	// @ts-expect-error a string output is not an "a" output
	const narrowed: SchemaWith<unknown, "a", never> = string().with;

	// Then: only the widening type-checks
	assertInstanceOf(wide, SchemaWith, "a widened namespace should be unchanged");

	assertInstanceOf(
		narrowed,
		SchemaWith,
		"a narrowed namespace should be unchanged at runtime",
	);
});

Deno.test(".array() parses every element with the receiver, and chains", async () => {
	/** The index of the element that isn't digits. */
	const FAILING_INDEX = 1;

	// Given: an array of digit strings, built by the method
	const all = digits.array();

	// When: parsing a valid array and one with a failing element
	const parsed = all.parseSync({ input: ["1", "22"], panics });
	const invalid = await all.parse({ input: ["1", "x"], panics }).wait();
	const found = invalid.resume().unwrapErr();

	// Then: it is a main Schema of arrays, reporting each element at its index
	assertInstanceOf(all, Schema, ".array() should return a main Schema");

	assertEquals(
		parsed,
		Ok([1, 22]),
		"every element should be parsed by the receiver",
	);

	assertEquals(
		entries(found),
		[{ path: [FAILING_INDEX], error: NOT_DIGITS }],
		"the failing element should be reported at its index with its error",
	);
});

Deno.test(".optional() and .nullable() pass undefined and null through", () => {
	/** The smallest number the schema accepts. */
	const MINIMUM = 0;

	/** A number just under {@linkcode MINIMUM}. */
	const UNDER = -1;

	// Given: a number schema that may be missing or null
	const maybe = number({ min: MINIMUM }).optional().nullable();

	// When: parsing undefined, null, a valid and an invalid number

	// Then: the modifiers pass their value through and the rest is checked
	assertEquals(
		maybe.parseSync({ input: undefined, panics }),
		Ok(undefined),
		".optional() should pass undefined through",
	);

	assertEquals(
		maybe.parseSync({ input: null, panics }),
		Ok(null),
		".nullable() should pass null through",
	);

	assertEquals(
		maybe.parseSync({ input: 1, panics }),
		Ok(1),
		"a number at or over the minimum should parse",
	);

	assertEquals(
		maybe.parseSync({ input: UNDER, panics }),
		Err(
			ParseError(
				TooSmall({
					input: UNDER,
					origin: "number",
					minimum: MINIMUM,
					inclusive: true,
				}),
			),
		),
		"a number under the minimum should still be checked, failing with TooSmall",
	);
});

Deno.test("the modifiers' types: arrays, optional values and nullable values", () => {
	// Given: schemas built with the modifier methods, and a key-optional field
	const tags = string().array();
	const user = object({
		shape: {
			name: string(),
			age: number().optional(),
			email: { schema: string(), key: "optional" },
			tags,
		},
	});
	const nickname = string().nullable();

	// When: reading their types

	// Then: .array() maps the element's types, .optional() adds undefined to
	// the value (its key stays required), a key: "optional" entry makes the
	// key optional, and .nullable() adds null to the input and output
	assertType<IsExact<Input<typeof tags>, unknown>>(true);
	assertType<IsExact<Output<typeof tags>, string[]>>(true);
	assertType<IsExact<ErrorOf<typeof tags>, Issues<issueMini.SchemaIssue>>>(
		true,
	);
	assertType<
		IsExact<
			Output<typeof user>,
			{ name: string; tags: string[]; age: number | undefined; email?: string }
		>
	>(true);
	assertType<IsExact<Output<typeof nickname>, string | null>>(true);
	assertType<
		IsExact<Input<ReturnType<typeof digits.array>>, readonly string[]>
	>(true);
});

Deno.test("the Result-style transforms chain as methods and take main Results", async () => {
	/** The error the even check fails with. */
	const ODD = "odd";

	/** What an odd number recovers to. */
	const RECOVERED = -1;

	/** What inspectErr records for a failure. */
	const FAILURE_SEEN = 0;

	// Given: digits trimmed first, halved if even, logged, and recovered
	const seen: number[] = [];
	const halved = digits
		.preprocess((input: string) => input.trim())
		.andThen((n) => {
			if (n % 2 === 0) {
				return Ok<number, typeof ODD>(n / 2);
			}

			return Err<number, typeof ODD>(ODD);
		})
		.inspect((n) => {
			seen.push(n);
		})
		.inspectErr(() => {
			seen.push(FAILURE_SEEN);
		})
		.orElse((error) => {
			if (error === ODD) {
				return Promise.resolve(Ok(RECOVERED));
			}

			return Promise.resolve(Err(error));
		});
	// {}

	// When: parsing an even, an odd and a non-digit input, in order
	const results = [
		await halved.parse({ input: " 42 ", panics }).wait(),
		await halved.parse({ input: "7", panics }).wait(),
		await halved.parse({ input: "x", panics }).wait(),
	];

	// Then: each method ran in the chain's order and returned a main Schema
	// with the chain's types, and parse settled to main Outcomes
	assertEquals(
		results,
		[
			outcome.Ok(Ok(21)),
			outcome.Ok(Ok(RECOVERED)),
			outcome.Ok(Err(NOT_DIGITS)),
		],
		"an even input should halve, an odd one recover, and a non-digit fail",
	);
	for (const result of results) {
		assertInstanceOf(
			result,
			outcome.Outcome,
			"each parse should settle to a main Outcome",
		);
	}

	assertEquals(
		seen,
		[21, FAILURE_SEEN, FAILURE_SEEN],
		"inspect should see the halved value and inspectErr each failure, before orElse",
	);
	assertType<IsExact<Input<typeof halved>, string>>(true);
	assertType<IsExact<Output<typeof halved>, number>>(true);
	assertType<IsExact<ErrorOf<typeof halved>, string>>(true);

	assertInstanceOf(halved, Schema, "the chain should end in a main Schema");
});

Deno.test("each transform method views its receiver, exactly", () => {
	// Given: a schema with a view of its own
	const user = object({ shape: { name: string() } });

	// When: transforming it each way, and piping it
	const name = user.map((value) => value.name);
	const checked = user.inspect(() => {});
	const text = new Schema({
		parse: (input: unknown) => Ok<string, string>(String(input)),
	});
	const piped = text.pipe(digits);

	// Then: .inner is the receiver with its view, and .next the piped schema
	assertEquals(
		name.inner,
		user,
		"a mapped schema's .inner should be its receiver",
	);

	assertEquals(piped.inner, text, "a pipe's .inner should be its receiver");

	assertEquals(
		checked.inner.shape.name.parseSync({ input: "a", panics }),
		Ok("a"),
		"an inspected schema's .inner should keep the receiver's view",
	);

	assertEquals(piped.next, digits, "a pipe's .next should be the piped schema");
	assertType<IsExact<typeof name.inner, typeof user>>(true);
	assertType<IsExact<typeof checked.inner, typeof user>>(true);
	assertType<IsExact<typeof piped.next, typeof digits>>(true);
	assertType<IsExact<Output<typeof piped>, number>>(true);
});

Deno.test("a transform's view holds the receiver's view, not its own", () => {
	// Given: an object with a view
	const user = object({ shape: { name: string() } });

	// When: mapping it, then making the result optional
	const maybeName = user.map((value) => value.name).optional();

	// Then: the view reaches the object through each step, and no step
	// claims the object's shape as its own
	assertEquals(
		maybeName.inner.inner.shape.name.parseSync({ input: "a", panics }),
		Ok("a"),
		"the view should reach the object's shape through .optional() and .map()",
	);

	assertEquals(
		// @ts-expect-error a mapped schema's view is .inner, not the receiver's .shape
		user.map((value) => value.name).shape,
		undefined,
		"a mapped schema should not claim the receiver's .shape",
	);
});

Deno.test("a long chain of transforms and modifiers type-checks, keeping every step", () => {
	/** The input the chain parses. */
	const INPUT = "four";

	// Given: a long chain of .map and .optional steps
	const chain = string()
		.map((text) => text.length)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0)
		.optional()
		.map((length) => length ?? 0);
	// {}

	// When: parsing with it, and walking its view back
	const parsed = chain.parseSync({ input: INPUT, panics });
	const optionalStep = chain.inner.inner.inner.inner.inner;

	// Then: it parses through every step, and the view reaches back
	assertEquals(
		parsed,
		Ok(INPUT.length),
		"the input's length should pass through every step unchanged",
	);
	assertType<IsExact<Output<typeof chain>, number>>(true);

	assertEquals(
		optionalStep.parseSync({ input: undefined, panics }),
		Ok(undefined),
		"an .optional() step reached through the view should pass undefined",
	);
});

Deno.test(".with keeps the receiver's view: readonly views it, brand keeps it", () => {
	// Given: an object with a view
	const user = object({ shape: { name: string() } });

	// When: making it readonly and branding it through the namespace
	const frozen = user.with.readonly();
	const branded = user.with.brand("User");

	// Then: readonly's .inner is the receiver, and brand keeps its .shape
	assertEquals(frozen.inner, user, "readonly's .inner should be its receiver");

	assertEquals(
		branded.shape,
		user.shape,
		"a branded object should keep the receiver's .shape",
	);
	assertType<IsExact<typeof frozen.inner, typeof user>>(true);
	assertType<IsExact<typeof branded.shape, typeof user.shape>>(true);
	assertType<
		IsExact<Output<typeof branded>, Branded<{ name: string }, "User">>
	>(true);

	assertEquals(
		branded.shape.name.parseSync({ input: "a", panics }),
		Ok("a"),
		"the branded object's shape children should still parse",
	);

	assertInstanceOf(
		frozen,
		Schema,
		".with.readonly should return a main Schema",
	);

	assertInstanceOf(branded, Schema, ".with.brand should return a main Schema");
});

Deno.test("SchemaWith's Self defaults to the mini Schema, which every receiver widens to", () => {
	// Given: the namespace of an object with a view
	const user = object({ shape: { name: string() } });

	// When: widening it to the namespace of any schema of its types
	const plain: SchemaWith<
		unknown,
		{ name: string },
		Issues<issueMini.SchemaIssue>
	> = user.with;

	// Then: it type-checks, and its methods drop the view they can't see
	const frozen = plain.readonly();
	assertType<
		IsExact<
			typeof frozen.inner,
			mini.Schema<unknown, { name: string }, Issues<issueMini.SchemaIssue>>
		>
	>(true);

	assertEquals(
		frozen.inner,
		user,
		"the widened namespace should still hold the receiver at runtime",
	);
});

Deno.test("brand returns a main subclass instance itself, keeping its members", () => {
	/** The subclass's own member. */
	const TAG = "t";

	/** The brand applied both ways. */
	const BRAND = "B";

	// Given: a user subclass of the main Schema
	class Tagged extends Schema<string, string, never> {
		readonly tag: string = TAG;
	}
	const tagged = new Tagged({ parse: (input: string) => Ok(input) });

	// When: branding it through the namespace and the algebra function
	const viaWith = tagged.with.brand(BRAND);
	const viaFunction = brand(tagged, BRAND);

	// Then: each is the receiver itself, so its subclass and members survive
	assertEquals(
		viaWith === tagged,
		true,
		".with.brand should return its receiver itself",
	);

	assertEquals(
		viaFunction === tagged,
		true,
		"brand should return a main receiver itself",
	);

	assertEquals(viaWith.tag, TAG, "the subclass's member should survive brand");

	assertEquals(
		viaWith.parseSync({ input: "x", panics }),
		Ok("x"),
		"the branded subclass should parse as before",
	);
	assertType<IsExact<Output<typeof viaWith>, Branded<string, "B">>>(true);
	// @ts-expect-error a plain string is not the branded output
	const plain: Schema<string, Branded<string, "B">, never> = tagged;

	assertInstanceOf(plain, Tagged, "the receiver should keep its subclass");
});

Deno.test("brand converts a mini receiver to a main Schema with its view", () => {
	/** The mini schema's view. */
	const LABEL = "text";

	// Given: a mini schema with a view
	const labelled = mini.viewed({
		init: { parse: (input: string) => Ok(input) },
		view: { label: LABEL },
	});

	// When: branding it with the main algebra function
	const branded = brand(labelled, "Label");

	// Then: it is a main copy over the same params, with the view
	assertEquals(branded.label, LABEL, "the copy should keep the mini view");

	assertEquals(
		branded.parseSync({ input: "a", panics }),
		Ok("a"),
		"the copy should parse with the mini schema's parser",
	);

	assertInstanceOf(
		branded,
		Schema,
		"brand should convert a mini receiver to main",
	);
});
