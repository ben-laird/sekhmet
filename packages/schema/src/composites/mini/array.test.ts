/**
 * How `array` parses: every element through one item schema, each issue at
 * its index, the length bounded by `minItems` and `maxItems`, pending only
 * when an element is, and a panicking element settling the whole array.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import {
	Err,
	Ok,
	type Result,
	unwrap,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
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
	type SchemaIssue,
	TooBig,
	TooSmall,
} from "@/src/issue/mini/core.ts";
import { array } from "./array.ts";
import { object } from "./object.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

/** A sync item schema accepting numbers, failing anything else. */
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

Deno.test("array parses every element", () => {
	/** A numeric array, kept as it is. */
	const COUNTS = [1, 2, 3];

	// Given: an array of numbers
	const counts = array({ item: count });

	// When: parsing a numeric array
	const parsed = unwrap(parseSync(counts, { input: COUNTS, panics }));

	// Then: every element is kept, in order
	assertEquals(
		parsed,
		COUNTS,
		"an array of valid elements should parse to the same elements, in order",
	);
});

Deno.test("array reports every failing element at its index", async () => {
	/** The error the count schema reports. */
	const NOT_A_NUMBER = "not a number";

	// Given: an array of objects with a number field
	const rows = array({ item: object({ shape: { n: count } }) });

	// When: parsing an array whose first and third rows are wrong
	const issues = unwrapErr(
		resume(
			await wait(
				parse(rows, { input: [{ n: "a" }, { n: 2 }, { n: "c" }], panics }),
			),
		),
	);

	// Then: each issue's path starts at its index
	assertEquals(
		entries(issues),
		[
			{ path: [0, "n"], error: NOT_A_NUMBER },
			{ path: [2, "n"], error: NOT_A_NUMBER },
		],
		"each failing row's issue should be reported under the row's index",
	);
});

Deno.test("array rejects non-arrays with InvalidType at the root", async () => {
	// Given: an array schema
	const counts = array({ item: count });

	// When: parsing an array-like object
	const input = { 0: 1, length: 1 };
	const issues = unwrapErr(
		resume(await wait(parse(counts, { input, panics }))),
	);

	// Then: one InvalidType issue is reported at the root
	assertEquals(
		entries(issues),
		[{ path: [], error: InvalidType({ input, expected: "array" }) }],
		"an array-like object should fail with one InvalidType at the root",
	);
});

Deno.test("array is resolved for sync elements and pending otherwise, collecting every issue", async () => {
	/** A valid one-element array, parsed by both schemas. */
	const ONE_COUNT = [1];

	// Given: arrays of a sync and an async element schema
	const now = array({ item: count });
	const later = array({ item: laterCount });

	// When: parsing with each
	const nowKind = unionKinds(parse(now, { input: ONE_COUNT, panics }));
	const laterKind = unionKinds(parse(later, { input: ONE_COUNT, panics }));
	const issues = unwrapErr(
		resume(await wait(parse(later, { input: ["a", 2, "c"], panics }))),
	);

	// Then: the async array is pending and still reports every element
	assertEquals(
		nowKind,
		"Resolved",
		"an array of a sync item schema should parse to a resolved vow",
	);

	assertEquals(
		laterKind,
		"Pending",
		"an array of an async item schema should parse to a pending vow",
	);

	assertEquals(
		entries(issues).map(({ path }) => {
			return path;
		}),
		[[0], [2]],
		"an async array should still report every failing element",
	);
});

Deno.test("minItems and maxItems bound the array's length, inclusively", async (t) => {
	/** The fewest elements the array accepts. */
	const MIN_ITEMS = 1;

	/** The most elements the array accepts. */
	const MAX_ITEMS = 2;

	// Given: an array of one to two numbers
	const bounded = array({
		item: count,
		minItems: MIN_ITEMS,
		maxItems: MAX_ITEMS,
	});

	await t.step("lengths within the bounds pass", () => {
		/** An array exactly at {@linkcode MIN_ITEMS}. */
		const AT_MINIMUM = [1];

		/** An array exactly at {@linkcode MAX_ITEMS}. */
		const AT_MAXIMUM = [1, 2];

		// When: parsing arrays of one and two numbers

		// Then: both pass
		assertEquals(
			unwrap(parseSync(bounded, { input: AT_MINIMUM, panics })),
			AT_MINIMUM,
			"an array at the minimum length should pass, since the bound is inclusive",
		);

		assertEquals(
			unwrap(parseSync(bounded, { input: AT_MAXIMUM, panics })),
			AT_MAXIMUM,
			"an array at the maximum length should pass, since the bound is inclusive",
		);
	});

	await t.step("too short fails with TooSmall at the root", async () => {
		// When: parsing an empty array
		const issues = unwrapErr(
			resume(await wait(parse(bounded, { input: [], panics }))),
		);

		// Then: one TooSmall issue is reported at the root
		assertEquals(
			entries(issues),
			[
				{
					path: [],
					error: TooSmall({
						input: [],
						origin: "array",
						minimum: MIN_ITEMS,
						inclusive: true,
					}),
				},
			],
			"an array under the minimum length should fail with one TooSmall at the root",
		);
	});

	await t.step("too long fails with TooBig at the root", async () => {
		// When: parsing three numbers
		const input = [1, 2, 3];
		const issues = unwrapErr(
			resume(await wait(parse(bounded, { input, panics }))),
		);

		// Then: one TooBig issue is reported at the root
		assertEquals(
			entries(issues),
			[
				{
					path: [],
					error: TooBig({
						input,
						origin: "array",
						maximum: MAX_ITEMS,
						inclusive: true,
					}),
				},
			],
			"an array over the maximum length should fail with one TooBig at the root",
		);
	});
});

Deno.test("a length check also reports alongside failing elements", async () => {
	/** The most elements the array accepts, one fewer than parsed. */
	const MAX_ITEMS = 1;

	// Given: an array of at most one number
	const single = array({ item: count, maxItems: MAX_ITEMS });

	// When: parsing two wrong elements
	const issues = unwrapErr(
		resume(await wait(parse(single, { input: ["a", "b"], panics }))),
	);

	// Then: both element issues and the length issue are reported
	assertEquals(
		entries(issues).map(({ path }) => {
			return path;
		}),
		[[0], [1], []],
		"each failing element's issue and then the length issue at the root should be reported",
	);
});

Deno.test("array panics when an element panics, once every element settles", async () => {
	/** The one element the item schema rejects on. */
	const BAD = "bad";

	// Given: a recording panic runtime
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));

	// Given: an element schema that rejects for one value, beside async siblings
	const bug = new Panic({ message: "bug", cause: null });
	const element = new Schema({
		parse: (input: unknown): Promise<Result<unknown, "never">> => {
			return input === BAD ? Promise.reject(bug) : Promise.resolve(Ok(input));
		},
	});

	// When: parsing an array holding the bad value
	const outcome = await wait(
		parse(array({ item: element }), {
			input: [1, BAD, 3],
			panics: recording,
		}),
	);

	// Then: the array settles as the element's panic, reported once
	assertEquals(
		outcome,
		Panicked(bug),
		"the array should settle as the element's panic payload",
	);

	assertEquals(reported, [bug], "the element's panic should be reported once");
});

Deno.test("array infers its input, output and error types", () => {
	// Given: arrays of a loose and a typed element schema
	const counts = array({ item: count });
	const lengths = array({
		item: new Schema({ parse: (input: string) => Ok(input.length) }),
	});
	const bounded = array({ item: count, minItems: 1 });

	// When: reading their types

	// Then: the output is an array of the element's output, the error
	// flattens it with SchemaIssue, and a typed element types the input
	assertType<IsExact<Input<typeof counts>, unknown>>(true);
	assertType<IsExact<Output<typeof counts>, number[]>>(true);
	assertType<
		IsExact<ErrorOf<typeof counts>, Issues<"not a number" | SchemaIssue>>
	>(true);
	assertType<IsExact<Input<typeof lengths>, readonly string[]>>(true);
	assertType<
		IsExact<ErrorOf<typeof bounded>, Issues<"not a number" | SchemaIssue>>
	>(true);
});

Deno.test("array views its element schema, exactly as passed", () => {
	// Given: an element schema that is itself an object with a view
	const point = object({ shape: { x: count } });

	// When: building an array of it
	const points = array({ item: point, minItems: 1 });

	// Then: .item is the element schema, typed with its own view
	assertStrictEquals(
		points.item,
		point,
		"the array's item should be the element schema passed",
	);

	assertStrictEquals(
		points.item.shape.x,
		count,
		"the item's own view should reach the schemas it was built from",
	);
	assertType<IsExact<typeof points.item, typeof point>>(true);
	assertType<IsExact<Output<typeof points>, { x: number }[]>>(true);
});
