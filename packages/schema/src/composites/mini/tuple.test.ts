/**
 * How `tuple` parses: each element through its own schema, each issue at
 * its index, a missing element as `undefined`, extra elements as one
 * `TooBig`, and pending when any element is.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { resume } from "@sekhmet/panic/outcome/mini";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	InvalidType,
	type SchemaIssue,
	TooBig,
} from "@/src/core/mini/issue.ts";
import { entries, type Issues } from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import { optional } from "./modifiers.ts";
import { tuple } from "./tuple.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

/** A sync element schema accepting strings, failing anything else. */
const text: Schema<unknown, string, "not text"> = new Schema({
	parse: (input) => {
		return typeof input === "string" ? Ok(input) : Err("not text");
	},
});

/** A sync element schema accepting numbers, failing anything else. */
const count: Schema<unknown, number, "not a number"> = new Schema({
	parse: (input) => {
		return typeof input === "number" ? Ok(input) : Err("not a number");
	},
});

/** {@linkcode count}, settling a tick later. */
const laterCount: Schema<unknown, number, "not a number"> = new Schema({
	parse: (input) => {
		return Promise.resolve(
			typeof input === "number" ? Ok(input) : Err("not a number"),
		);
	},
});

Deno.test("tuple parses each element with its own schema", () => {
	/** A (text, number) pair, kept as it is. */
	const PAIR = ["apples", 3];

	// Given: a (text, number) tuple
	const pair = tuple([text, count]);

	// When: parsing a matching array
	const parsed = unwrap(parseSync(pair, { input: PAIR, panics }));

	// Then: both elements are kept
	assertEquals(
		parsed,
		PAIR,
		"a matching array should parse to the same elements",
	);
});

Deno.test("tuple reports every failing element at its index", async () => {
	// Given: a (text, number) tuple
	const pair = tuple([text, count]);

	// When: parsing an array where both elements are wrong
	const issues = unwrapErr(
		resume(await wait(parse(pair, { input: [1, "x"], panics }))),
	);

	// Then: each issue is at its index
	assertEquals(
		entries(issues),
		[
			{ path: [0], error: "not text" },
			{ path: [1], error: "not a number" },
		],
		"each failing element's own issue should be reported at its index",
	);
});

Deno.test("tuple parses missing elements as undefined", async () => {
	/** A string for the required first element. */
	const TEXT = "apples";

	// Given: a tuple whose second element is optional
	const pair = tuple([text, optional(count)]);

	// When: parsing a one-element array, and an empty one
	const parsed = unwrap(parseSync(pair, { input: [TEXT], panics }));
	const issues = unwrapErr(
		resume(await wait(parse(pair, { input: [], panics }))),
	);

	// Then: the optional element is undefined; the required one fails
	assertEquals(
		parsed,
		[TEXT, undefined],
		"a missing optional element should parse as undefined",
	);

	assertEquals(
		entries(issues),
		[{ path: [0], error: "not text" }],
		"a missing required element should fail at its index",
	);
});

Deno.test("tuple rejects extra elements with TooBig, after element issues", async () => {
	/** The tuple's length, one fewer than parsed. */
	const LENGTH = 1;

	// Given: a one-element tuple
	const single = tuple([text]);

	// When: parsing a wrong first element plus an extra one
	const input = [1, 2];
	const issues = unwrapErr(
		resume(await wait(parse(single, { input, panics }))),
	);

	// Then: the element issue comes first, then TooBig at the root
	assertEquals(
		entries(issues),
		[
			{ path: [0], error: "not text" },
			{
				path: [],
				error: TooBig({
					input,
					origin: "array",
					maximum: LENGTH,
					inclusive: true,
				}),
			},
		],
		"element issues should come first, then one TooBig at the root bounded by the tuple's length",
	);
});

Deno.test("tuple rejects non-arrays with InvalidType at the root", async () => {
	/** A non-array input. */
	const INPUT = "apples";

	// Given: a tuple schema
	const single = tuple([text]);

	// When: parsing a string
	const issues = unwrapErr(
		resume(await wait(parse(single, { input: INPUT, panics }))),
	);

	// Then: one InvalidType issue is reported at the root
	assertEquals(
		entries(issues),
		[{ path: [], error: InvalidType({ input: INPUT, expected: "array" }) }],
		"a non-array should fail with one InvalidType at the root",
	);
});

Deno.test("tuple is pending when any element is", async () => {
	/** A valid (text, number) pair. */
	const PAIR = ["a", 1];

	// Given: a tuple with an async element
	const pair = tuple([text, laterCount]);

	// When: parsing it
	const kind = unionKinds(parse(pair, { input: PAIR, panics }));

	// Then: the parse is pending and still succeeds
	assertEquals(
		kind,
		"Pending",
		"a tuple with an async element should parse to a pending vow",
	);

	assertEquals(
		unwrap(resume(await wait(parse(pair, { input: PAIR, panics })))),
		PAIR,
		"the pending parse should still settle to the elements",
	);
});

Deno.test("tuple infers its input, output and error types", () => {
	// Given: a loose tuple and one with a typed element
	const pair = tuple([text, count]);
	const typed = tuple([
		text,
		new Schema({ parse: (input: string) => Ok(input.length) }),
	]);

	// When: reading their types

	// Then: output and input are tuples; the error flattens each element's
	assertType<IsExact<Input<typeof pair>, unknown>>(true);
	assertType<IsExact<Output<typeof pair>, [string, number]>>(true);
	assertType<
		IsExact<
			ErrorOf<typeof pair>,
			Issues<"not text" | "not a number" | SchemaIssue>
		>
	>(true);
	assertType<IsExact<Input<typeof typed>, readonly [unknown, string]>>(true);
});

Deno.test("tuple views its element schemas, exactly as passed", () => {
	// Given: element schemas, one wrapped
	const maybeCount = optional(count);

	// When: building a tuple of them
	const pair = tuple([text, maybeCount]);

	// Then: .items is the tuple passed, each element keeping its type
	assertStrictEquals(
		pair.items[0],
		text,
		"the first item should be the schema passed",
	);

	assertStrictEquals(
		pair.items[1].inner,
		count,
		"the wrapped item should keep its own view",
	);
	assertType<
		IsExact<typeof pair.items, readonly [typeof text, typeof maybeCount]>
	>(true);
	assertType<IsExact<Output<typeof pair>, [string, number | undefined]>>(true);
});
