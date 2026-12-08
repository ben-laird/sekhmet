/**
 * How `union` parses: its options run in order and the first to accept
 * wins, a value none accepts fails with one `InvalidUnion` carrying each
 * option's issues, an async option makes it pending, and an option's panic
 * settles it without trying the next.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Some } from "@sekhmet/enum/option/mini";
import {
	Err,
	Ok,
	type Result,
	unwrap,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { Panicked, resume } from "@sekhmet/panic/outcome/mini";
import { value, wait } from "@sekhmet/vow/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	entries,
	fromError,
	type Issues,
	issues,
} from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import { InvalidUnion, type SchemaIssue } from "@/src/issue/mini/core.ts";
import { object } from "./object.ts";
import { union } from "./union.ts";

/** The panic runtime every parse in this file runs under. */
const panics = definePanicRuntime();

/** A sync option accepting strings, failing anything else. */
const text: Schema<unknown, string, "not text"> = new Schema({
	parse: (input) => {
		return typeof input === "string" ? Ok(input) : Err("not text");
	},
});

/** A sync option accepting numbers, failing anything else. */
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

Deno.test("union accepts what any option accepts", () => {
	/** A string, accepted by the first option. */
	const TEXT = "a";

	/** A number, accepted by the second option. */
	const COUNT = 1;

	// Given: a union of text and number
	const textOrCount = union([text, count]);

	// When: parsing a string and a number

	// Then: both are accepted
	assertEquals(
		unwrap(parseSync(textOrCount, { input: TEXT, panics })),
		TEXT,
		"a value the first option accepts should parse through it",
	);

	assertEquals(
		unwrap(parseSync(textOrCount, { input: COUNT, panics })),
		COUNT,
		"a value only the second option accepts should parse through it",
	);
});

Deno.test("union's first matching option wins and later options don't run", () => {
	/** A string both options accept. */
	const TEXT = "a";

	// Given: two options that both accept strings, the second counting calls
	let calls = 0;
	const counted = new Schema({
		parse: (input: unknown) => {
			calls += 1;
			return Ok(`second: ${String(input)}`);
		},
	});
	const either = union([text, counted]);

	// When: parsing a string
	const parsed = unwrap(parseSync(either, { input: TEXT, panics }));

	// Then: the first option's output is used, and the second never ran
	assertEquals(
		parsed,
		TEXT,
		"the first option to accept should give the output",
	);

	assertEquals(calls, 0, "no option after the first to accept should run");
});

Deno.test("union fails with InvalidUnion carrying each option's issues", async () => {
	// Given: a union of text and an object
	const either = union([text, object({ shape: { n: count } })]);

	// When: parsing a value neither accepts
	const input = { n: "x" };
	const found = unwrapErr(resume(await wait(parse(either, { input, panics }))));

	// Then: one InvalidUnion at the root holds each option's issues in order
	assertEquals(
		entries(found),
		[
			{
				path: [],
				error: InvalidUnion({
					input,
					branches: [
						fromError("not text"),
						issues([{ path: ["n"], error: "not a number" }]),
					],
				}),
			},
		],
		"a value no option accepts should fail with one InvalidUnion at the root, holding each option's issues in order",
	);
});

Deno.test("union is pending when an option it runs is", async () => {
	/** A string the async first option rejects and the second accepts. */
	const TEXT = "a";

	// Given: a union whose first option is async
	const either = union([laterCount, text]);

	// When: parsing a value the async option rejects
	const kind = unionKinds(parse(either, { input: TEXT, panics }));

	// Then: the parse is pending and falls through to the next option
	assertEquals(
		kind,
		"Pending",
		"a union that runs an async option should parse to a pending vow",
	);

	assertEquals(
		unwrap(resume(await wait(parse(either, { input: TEXT, panics })))),
		TEXT,
		"once the async option fails, the next option should accept the value",
	);
});

Deno.test("union panics on an option's panic, without trying the next", () => {
	// Given: a recording panic runtime
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));

	// Given: a union whose first option throws, and a second that counts runs
	const bug = new Panic({ message: "bug", cause: null });
	let tried = 0;
	const throwing = new Schema({
		parse: (_input: unknown): Result<string, "never"> => {
			throw bug;
		},
	});
	const counted = new Schema({
		parse: (input: unknown) => {
			tried += 1;
			return Ok(input);
		},
	});

	// When: parsing
	const outcome = value(
		parse(union([throwing, counted]), { input: "a", panics: recording }),
	);

	// Then: the union panics, reported once, and the next option never ran
	assertEquals(
		outcome,
		Some(Panicked(bug)),
		"an option's panic should settle the union, synchronously, as that panic",
	);

	assertEquals(reported, [bug], "the option's panic should be reported once");

	assertEquals(tried, 0, "no option after a panicking one should run");
});

Deno.test("union infers its input, output and error types", () => {
	// Given: a loose union, and one with a typed option
	const either = union([text, count]);
	const typed = union([
		text,
		new Schema({ parse: (input: string) => Ok(input.length) }),
	]);

	// When: reading their types

	// Then: the output is the options' union, the input their intersection
	assertType<IsExact<Input<typeof either>, unknown>>(true);
	assertType<IsExact<Output<typeof either>, string | number>>(true);
	assertType<IsExact<ErrorOf<typeof either>, Issues<SchemaIssue>>>(true);
	assertType<IsExact<Input<typeof typed>, string>>(true);
});

Deno.test("union views its options, exactly as passed", () => {
	// Given: options, one an object with a view
	const named = object({ shape: { name: text } });

	// When: building a union of them
	const either = union([named, count]);

	// Then: .options is the tuple passed, each option keeping its type
	assertStrictEquals(
		either.options[0].shape.name,
		text,
		"the first option should keep its own view",
	);

	assertStrictEquals(
		either.options[1],
		count,
		"the second option should be the schema passed",
	);
	assertType<
		IsExact<typeof either.options, readonly [typeof named, typeof count]>
	>(true);
	assertType<IsExact<Output<typeof either>, { name: string } | number>>(true);
});
