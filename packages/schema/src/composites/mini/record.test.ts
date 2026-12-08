/**
 * How `record` parses: every key through its key schema and every value
 * through its value schema, each issue at its key, the output keyed by the
 * key schema's output, and pending when the value schema is.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { resume } from "@sekhmet/panic/outcome/mini";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, type Flatten, type Issues } from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import { InvalidType, type SchemaIssue } from "@/src/issue/mini/core.ts";
import { enumOf } from "./enum-of.ts";
import { optional } from "./modifiers.ts";
import { record } from "./record.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

/** The longest name {@linkcode name} accepts. */
const MAX_NAME_LENGTH = 3;

/** A key schema accepting names of up to {@linkcode MAX_NAME_LENGTH}. */
const name: Schema<string, string, "too long"> = new Schema({
	parse: (input) => {
		return input.length <= MAX_NAME_LENGTH ? Ok(input) : Err("too long");
	},
});

/** A sync value schema accepting numbers, failing anything else. */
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

Deno.test("record parses every key and value", () => {
	/** Scores under short names, kept as they are. */
	const SCORES = { ada: 3, bo: 4 };

	// Given: a record from short names to numbers
	const scores = record({ key: name, value: count });

	// When: parsing a matching object
	const parsed = unwrap(parseSync(scores, { input: SCORES, panics }));

	// Then: every entry is kept
	assertEquals(
		parsed,
		SCORES,
		"an object of valid keys and values should parse to the same entries",
	);
});

Deno.test("record reports failing keys and values at their key", async () => {
	/** A name longer than {@linkcode MAX_NAME_LENGTH}. */
	const LONG_NAME = "alexandra";

	// Given: a record from short names to numbers
	const scores = record({ key: name, value: count });

	// When: parsing a bad key and, under another key, a bad value
	const issues = unwrapErr(
		resume(
			await wait(
				parse(scores, { input: { [LONG_NAME]: 1, bo: "x", cy: 2 }, panics }),
			),
		),
	);

	// Then: each issue is at its key, in key order
	assertEquals(
		entries(issues),
		[
			{ path: [LONG_NAME], error: "too long" },
			{ path: ["bo"], error: "not a number" },
		],
		"a failing key and a failing value should each be reported at their key, in key order",
	);
});

Deno.test("record outputs the key schema's output as the key", () => {
	// Given: a record whose key schema upper-cases
	const upper = new Schema({
		parse: (input: string) => Ok(input.toUpperCase()),
	});
	const scores = record({ key: upper, value: count });

	// When: parsing an object
	const parsed = unwrap(parseSync(scores, { input: { ada: 3 }, panics }));

	// Then: the output is keyed by the transformed key
	assertEquals(
		parsed,
		{ ADA: 3 },
		"the output should be keyed by the key schema's output",
	);
});

Deno.test("record rejects non-objects with InvalidType at the root", async () => {
	/** An array, which a record rejects. */
	const INPUT = [1];

	// Given: a record schema
	const scores = record({ key: name, value: count });

	// When: parsing an array
	const issues = unwrapErr(
		resume(await wait(parse(scores, { input: INPUT, panics }))),
	);

	// Then: one InvalidType issue is reported at the root
	assertEquals(
		entries(issues),
		[{ path: [], error: InvalidType({ input: INPUT, expected: "object" }) }],
		"an array should fail with one InvalidType at the root",
	);
});

Deno.test("record is pending when its value schema is", async () => {
	/** A valid one-entry record. */
	const SCORES = { ada: 1 };

	// Given: a record with an async value schema
	const scores = record({ key: name, value: laterCount });

	// When: parsing with it
	const kind = unionKinds(parse(scores, { input: SCORES, panics }));

	// Then: the parse is pending and still succeeds
	assertEquals(
		kind,
		"Pending",
		"a record with an async value schema should parse to a pending vow",
	);

	assertEquals(
		unwrap(resume(await wait(parse(scores, { input: SCORES, panics })))),
		SCORES,
		"the pending parse should still settle to the entries",
	);
});

Deno.test("record infers its input, output and error types", () => {
	// Given: records with string keys and with finite keys
	const scores = record({ key: name, value: count });
	const flags = record({ key: enumOf(["a", "b"]), value: count });

	// When: reading their types

	// Then: string keys give a Record; finite keys are each optional
	assertType<IsExact<Input<typeof scores>, unknown>>(true);
	assertType<IsExact<Output<typeof scores>, Record<string, number>>>(true);
	assertType<IsExact<Output<typeof flags>, { a?: number; b?: number }>>(true);
	assertType<
		IsExact<
			ErrorOf<typeof scores>,
			Issues<"too long" | "not a number" | SchemaIssue>
		>
	>(true);
});

Deno.test("record views its key and value schemas, and still infers every type", () => {
	// Given: a literal key schema and a value schema with a view
	const level = enumOf(["low", "high"]);
	const scores = optional(count);

	// When: building records from them
	const byName = record({ key: name, value: count });
	const byLevel = record({ key: level, value: scores });

	// Then: .key and .value are the schemas passed, exactly, and the record's
	// input, output and error are inferred as before
	assertStrictEquals(
		byName.key,
		name,
		"the record's key should be the key schema passed",
	);

	assertStrictEquals(
		byLevel.value.inner,
		count,
		"the record's value should keep its own view",
	);
	assertType<IsExact<typeof byLevel.key, typeof level>>(true);
	assertType<IsExact<typeof byLevel.value, typeof scores>>(true);
	assertType<IsExact<Input<typeof byName>, unknown>>(true);
	assertType<IsExact<Output<typeof byName>, Record<string, number>>>(true);
	assertType<
		IsExact<
			Output<typeof byLevel>,
			Partial<Record<"low" | "high", number | undefined>>
		>
	>(true);
	assertType<
		IsExact<
			ErrorOf<typeof byName>,
			Issues<Flatten<"too long" | "not a number"> | SchemaIssue>
		>
	>(true);
});
