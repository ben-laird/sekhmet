/**
 * `toStandard` exposes a sekhmet `Schema` of `unknown` as a Standard Schema
 * v1: `validate` answers synchronously when the parse is resolved and with a
 * Promise when it is pending, reports one Standard issue per `Issues` entry
 * (formatted by `formatIssue`, or by a `toIssue` option that other errors
 * require), and reports a panic once before resuming it out of `validate`.
 */
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import {
	definePanicRuntime,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertRejects,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type Issues, issues } from "@/src/core/mini/issues.ts";
import { Schema } from "@/src/core/mini/schema.ts";
import {
	InvalidType,
	type SchemaIssue,
	TooSmall,
} from "@/src/issue/mini/core.ts";
import type { InferStandardInput, InferStandardOutput } from "./spec.ts";
import { toStandard } from "./to-standard.ts";

const panics = definePanicRuntime();

/** A schema of `unknown` to `string`, failing with an `InvalidType` issue. */
const text = new Schema({
	parse: (input: unknown) => {
		if (typeof input === "string") {
			return Ok(input);
		}
		return Err(InvalidType({ input, expected: "string" }));
	},
});

Deno.test("toStandard declares Standard Schema v1 from the sekhmet vendor", () => {
	// Given: a schema whose input is unknown

	// When: exposing it as a Standard Schema
	const standard = toStandard({ panics, schema: text });

	// Then: its props name version 1 and the sekhmet vendor
	assertEquals(
		standard["~standard"].version,
		1,
		"the props should declare Standard Schema version 1",
	);

	assertEquals(
		standard["~standard"].vendor,
		"sekhmet",
		"the props should name sekhmet as the vendor",
	);
});

Deno.test("toStandard types infer the schema's output", () => {
	// Given: a schema of unknown to string

	// When: exposing it as a Standard Schema
	const standard = toStandard({ panics, schema: text });

	// Then: Standard inference sees unknown in and string out
	assertType<IsExact<InferStandardInput<typeof standard>, unknown>>(true);
	assertType<IsExact<InferStandardOutput<typeof standard>, string>>(true);
});

Deno.test("toStandard validates synchronously when the parse is resolved", () => {
	// Given: a synchronous schema exposed as a Standard Schema
	/** A valid string, which `text` outputs unchanged. */
	const VALID = "a";

	const standard = toStandard({ panics, schema: text });

	// When: validating a valid and an invalid value
	const valid = standard["~standard"].validate(VALID);
	const invalid = standard["~standard"].validate(1);

	// Then: both results are plain objects, not promises
	assertEquals(
		valid,
		{ value: VALID },
		"a valid value should validate synchronously to its output",
	);

	assertEquals(
		invalid,
		{ issues: [{ message: "Expected string, received number" }] },
		"an invalid value should validate synchronously to formatIssue's message",
	);
});

Deno.test("toStandard returns a Promise when the parse is pending", async () => {
	// Given: an asynchronous schema exposed as a Standard Schema
	/** A valid string, which the schema outputs unchanged. */
	const VALID = "a";

	const standard = toStandard({
		panics,
		schema: new Schema({
			parse: (input: unknown) => {
				if (typeof input === "string") {
					return Promise.resolve(Ok(input));
				}
				return Promise.resolve(Err(InvalidType({ input, expected: "string" })));
			},
		}),
	});

	// When: validating a valid and an invalid value
	const valid = standard["~standard"].validate(VALID);
	const invalid = standard["~standard"].validate(null);

	// Then: both results are promises of the Standard results
	assertInstanceOf(
		valid,
		Promise,
		"a pending parse of a valid value should validate to a Promise",
	);

	assertInstanceOf(
		invalid,
		Promise,
		"a pending parse of an invalid value should validate to a Promise",
	);

	assertEquals(
		await valid,
		{ value: VALID },
		"the Promise for a valid value should settle to its output",
	);

	assertEquals(
		await invalid,
		{ issues: [{ message: "Expected string, received null" }] },
		"the Promise for an invalid value should settle to formatIssue's message",
	);
});

Deno.test("toStandard reports one issue per Issues entry, with its path", () => {
	// Given: a schema failing with Issues<SchemaIssue> at nested paths
	const found = issues([
		{ path: ["name"], error: InvalidType({ input: 1, expected: "string" }) },
		{
			path: ["tags", 0],
			error: TooSmall({
				input: [],
				origin: "array",
				minimum: 1,
				inclusive: true,
			}),
		},
	]);
	const standard = toStandard({
		panics,
		schema: new Schema({ parse: (_: unknown) => Err(found) }),
	});

	// When: validating any value
	const result = standard["~standard"].validate({});

	// Then: each entry is an issue with formatIssue's message and its path
	assertEquals(
		result,
		{
			issues: [
				{ message: "Expected string, received number", path: ["name"] },
				{
					message: "Too small: expected array to have >= 1 items",
					path: ["tags", 0],
				},
			],
		},
		"each Issues entry should be one Standard issue with formatIssue's message at the entry's path",
	);
});

Deno.test("toStandard keeps symbol path segments", () => {
	// Given: an Issues entry under a symbol key
	/** A symbol key, which a Standard path may hold as is. */
	const KEY = Symbol("key");

	const standard = toStandard({
		panics,
		schema: new Schema({
			parse: (input: unknown) => {
				return Err(
					issues([
						{ path: [KEY], error: InvalidType({ input, expected: "string" }) },
					]),
				);
			},
		}),
	});

	// When: validating
	const result = standard["~standard"].validate(1);

	// Then: the path holds the symbol itself
	assertEquals(
		result,
		{ issues: [{ message: "Expected string, received number", path: [KEY] }] },
		"a symbol path segment should reach the Standard issue unchanged",
	);
});

Deno.test("toStandard converts other errors with toIssue", async (t) => {
	await t.step("a message becomes an issue at the root", () => {
		// Given: a schema failing with a custom error, and a toIssue giving a message
		const even = new Schema({
			parse: (input: unknown) => {
				if (typeof input === "number" && input % 2 === 0) {
					return Ok(input);
				}
				return Err({ code: "odd" });
			},
		});
		const standard = toStandard({
			panics,
			schema: even,
			toIssue: ({ code }) => `Rejected: ${code}`,
		});

		// When: validating an odd number
		const result = standard["~standard"].validate(3);

		// Then: the message is the only issue, with no path
		assertEquals(
			result,
			{ issues: [{ message: "Rejected: odd" }] },
			"a message from toIssue should be the only issue, with no path",
		);
	});

	await t.step("an issue's own path follows the entry's path", () => {
		// Given: Issues of custom errors, and a toIssue that adds a path
		const standard = toStandard({
			panics,
			schema: new Schema({
				parse: (_: unknown) => {
					return Err(
						issues([
							{ path: ["outer"], error: "a" },
							{ path: [], error: "b" },
						]),
					);
				},
			}),
			toIssue: (error) => {
				return { message: `bad ${error}`, path: [{ key: "inner" }] };
			},
		});

		// When: validating
		const result = standard["~standard"].validate(undefined);

		// Then: each entry's path is prepended to toIssue's path
		assertEquals(
			result,
			{
				issues: [
					{ message: "bad a", path: ["outer", { key: "inner" }] },
					{ message: "bad b", path: [{ key: "inner" }] },
				],
			},
			"each entry's path should be prepended to the path toIssue gives",
		);
	});

	await t.step("toIssue may also format SchemaIssues", () => {
		// Given: a SchemaIssue schema with a custom toIssue
		/** The message the custom toIssue gives every issue. */
		const MESSAGE = "nope";

		const standard = toStandard({
			panics,
			schema: text,
			toIssue: () => MESSAGE,
		});

		// When: validating an invalid value
		const result = standard["~standard"].validate(1);

		// Then: toIssue's message replaces formatIssue's
		assertEquals(
			result,
			{ issues: [{ message: MESSAGE }] },
			"a toIssue option should replace formatIssue's message for a SchemaIssue",
		);
	});
});

Deno.test("toStandard's types enforce its contract", async (t) => {
	await t.step("SchemaIssue and Issues<SchemaIssue> need no options", () => {
		// Given: schemas failing with SchemaIssue, Issues<SchemaIssue>, or never
		/** What every schema here outputs, whatever its input. */
		const OUTPUT = 1;

		const issue = new Schema<unknown, number, SchemaIssue>({
			parse: (_) => Ok(OUTPUT),
		});
		const issues = new Schema<unknown, number, Issues<SchemaIssue>>({
			parse: (_) => {
				return Ok(OUTPUT);
			},
		});
		const infallible = new Schema<unknown, number, never>({
			parse: (_) => Ok(OUTPUT),
		});

		// When: exposing each without options
		const results = [
			toStandard({ panics, schema: issue }),
			toStandard({ panics, schema: issues }),
			toStandard({ panics, schema: infallible }),
		];

		// Then: each compiles and validates
		assertEquals(
			results.map((standard) => standard["~standard"].validate(0)),
			[{ value: OUTPUT }, { value: OUTPUT }, { value: OUTPUT }],
			"a schema failing with SchemaIssue, Issues<SchemaIssue> or never should validate without options",
		);
	});

	await t.step("an input other than unknown is a type error", () => {
		// Given: a schema that only accepts strings
		const length = new Schema({ parse: (input: string) => Ok(input.length) });

		// When: exposing it as a Standard Schema

		// Then: it does not compile
		// @ts-expect-error: Standard Schema validates unknown input
		toStandard({ panics, schema: length });
		// @ts-expect-error: even with a toIssue option
		toStandard({ panics, schema: length, toIssue: () => "" });
	});

	await t.step("other errors require toIssue", () => {
		// Given: schemas failing with a string and with Issues<string>
		const plain = new Schema<unknown, number, string>({ parse: (_) => Ok(1) });
		const located = new Schema<unknown, number, Issues<string>>({
			parse: (_) => Ok(1),
		});

		// When: exposing them without options

		// Then: neither compiles
		// @ts-expect-error: a string error needs toIssue
		toStandard({ panics, schema: plain });
		// @ts-expect-error: Issues<string> needs toIssue
		toStandard({ panics, schema: located });
	});

	await t.step("toIssue receives each flattened error", () => {
		// Given: a schema failing with a string or Issues<number>
		const mixed = new Schema<unknown, number, string | Issues<number>>({
			parse: (_) => {
				return Ok(1);
			},
		});

		// When: exposing it with a toIssue

		// Then: toIssue's parameter is the flattened error, string | number
		toStandard({
			panics,
			schema: mixed,
			toIssue: (error) => {
				assertType<IsExact<typeof error, string | number>>(true);
				return String(error);
			},
		});
	});

	await t.step("bypassing the types to omit toIssue panics", () => {
		// Given: a string-error schema exposed without toIssue, against the types
		/** What the broken-contract panic's message says is missing. */
		const MISSING_TO_ISSUE = "needs a toIssue option";

		/** The schema's error, which no default can turn into an issue. */
		const FAILURE = "bad";

		/** The code of the issue the broken-contract panic carries. */
		const MISSING_TO_ISSUE_CODE = "schema/MissingToIssue";

		/** That issue's message, which names no runtime value. */
		const MISSING_TO_ISSUE_MESSAGE =
			"An error that isn't a SchemaIssue needs a toIssue option.";

		const { panics, reported } = recordingPanics();
		// @ts-expect-error: deliberately bypasses the overloads
		const standard = toStandard({
			panics,
			schema: new Schema({ parse: (_: unknown) => Err(FAILURE) }),
		});

		// When: validating

		// Then: the broken contract panics, propagating to the caller unreported
		const thrown = assertThrows(
			() => standard["~standard"].validate(0),
			Panic,
			MISSING_TO_ISSUE,
			"validating a string error without toIssue should panic",
		);

		assertEquals(
			thrown.name,
			`Panic (${MISSING_TO_ISSUE_CODE})`,
			"the panic's name should be the issue's code",
		);

		// Then: its cause is an issue holding the error it can't convert
		const cause = panicIssue.readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			{
				code: panicIssue.code(cause),
				message: panicIssue.message(cause),
				value: panicIssue.value(cause),
			},
			{
				code: MISSING_TO_ISSUE_CODE,
				message: MISSING_TO_ISSUE_MESSAGE,
				value: { error: FAILURE },
			},
			"the issue should say toIssue is missing, holding the error",
		);

		assertEquals(
			reported,
			[],
			"the broken-contract panic should propagate to the caller without being reported",
		);
	});
});

/** A panic runtime whose hook records each payload it reports. */
function recordingPanics(): { panics: PanicRuntime; reported: unknown[] } {
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));

	return { panics: recording, reported };
}

Deno.test("toStandard reports a panic, then resumes it out of validate", async (t) => {
	/** The payload every panic here throws. */
	const BUG = new Panic({ message: "bug", cause: null });

	await t.step("a synchronous panic throws from validate", () => {
		// Given: a throwing schema, exposed under a recording runtime
		const { panics, reported } = recordingPanics();
		const standard = toStandard({
			panics,
			schema: new Schema({
				parse: (_input: unknown): Result<string, SchemaIssue> => {
					throw BUG;
				},
			}),
		});

		// When / Then: validate throws the payload, reported once
		assertThrows(
			() => standard["~standard"].validate("a"),
			Panic,
			BUG.message,
			"a panicking parse should throw its payload out of validate",
		);

		assertEquals(
			reported,
			[BUG],
			"the runtime should report the panic's payload once",
		);
	});

	await t.step("an asynchronous panic rejects validate's promise", async () => {
		// Given: a rejecting schema, exposed under a recording runtime
		const { panics, reported } = recordingPanics();
		const standard = toStandard({
			panics,
			schema: new Schema({
				parse: (_input: unknown): Promise<Result<string, SchemaIssue>> => {
					return Promise.reject(BUG);
				},
			}),
		});

		// When: validating
		const validated = standard["~standard"].validate("a");

		// Then: the promise rejects with the payload, reported once
		assertInstanceOf(
			validated,
			Promise,
			"a pending parse should validate to a Promise",
		);

		await assertRejects(
			() => Promise.resolve(validated),
			Panic,
			BUG.message,
			"a rejecting parse should reject validate's Promise with its payload",
		);

		assertEquals(
			reported,
			[BUG],
			"the runtime should report the rejection's payload once",
		);
	});

	for (const [timing, schema] of [
		["synchronous", new Schema({ parse: (_input: unknown) => Err("bad") })],
		[
			"asynchronous",
			new Schema({ parse: (_input: unknown) => Promise.resolve(Err("bad")) }),
		],
	] as const) {
		await t.step(`a ${timing} toIssue that throws`, async () => {
			// Given: a schema exposed with a toIssue that throws
			const { panics, reported } = recordingPanics();
			const standard = toStandard({
				panics,
				schema,
				toIssue: (): string => {
					throw BUG;
				},
			});

			// When: validating a failing value
			const validate = (): unknown => standard["~standard"].validate(0);

			// Then: validate throws (or rejects with) the payload, which
			// propagates to the waiting caller without being reported
			if (timing === "synchronous") {
				assertThrows(
					validate,
					Error,
					BUG.message,
					"a throwing toIssue should throw its payload out of a sync validate",
				);
			} else {
				await assertRejects(
					() => Promise.resolve(validate()),
					Error,
					BUG.message,
					"a throwing toIssue should reject an async validate's Promise with its payload",
				);
			}

			assertEquals(
				reported,
				[],
				"a toIssue panic should propagate to the caller without being reported",
			);
		});
	}
});
