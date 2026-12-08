/**
 * How a `Schema` parses and how its transforms compose: `parse` settles a
 * `Vow` of an `Outcome` (`Ok`, `Err`, or `Panicked` for a bug in user
 * code), `parseSync` gives a `Result` or reports an async parse, and `map`,
 * `mapErr`, `pipe`, `filter`, `andThen`, `orElse`, `inspect`, `inspectErr`
 * and `preprocess` each build a schema that views the one it wraps.
 */

import { match, union, unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Some } from "@sekhmet/enum/option/mini";
import * as main from "@sekhmet/enum/result";
import {
	Err,
	Ok,
	type Result,
	unwrap,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import {
	definePanicRuntime,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic/mini";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { isPending, value, wait } from "@sekhmet/vow/mini";
import {
	assertEquals,
	assertExists,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { object } from "@/src/composites/mini/object.ts";
import {
	type AnySchema,
	andThen,
	type ErrorOf,
	filter,
	type Infer,
	type Input,
	inspect,
	inspectErr,
	map,
	mapErr,
	type Output,
	orElse,
	parse,
	parseSync,
	pipe,
	preprocess,
	Schema,
} from "./schema.ts";
import type { TransformView } from "./view.ts";

const panics = definePanicRuntime();

/** A panic runtime whose hook records each payload it reports. */
function recordingPanics(): { panics: PanicRuntime; reported: unknown[] } {
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));

	return { panics: recording, reported };
}

Deno.test("parse settles a synchronous schema inside the call", () => {
	/** The input the doubling schema parses. */
	const INPUT = 10;

	// Given: a synchronous schema
	const schema = new Schema({ parse: (input: number) => Ok(input * 2) });

	// When: parsing input
	const parsing = parse(schema, { input: INPUT, panics });

	// Then: the vow is already resolved with Ok
	assertEquals(
		value(parsing),
		Some(outcome.Ok(Ok(INPUT * 2))),
		"a synchronous schema's parse should be settled as Ok when parse returns",
	);
});

Deno.test("parse settles an asynchronous schema once it resolves", async () => {
	/** The input the doubling schema parses. */
	const INPUT = 10;

	// Given: an asynchronous schema
	const schema = new Schema({
		parse: (input: number) => Promise.resolve(Ok(input * 2)),
	});

	// When: parsing input
	const parsing = parse(schema, { input: INPUT, panics });

	// Then: the vow is pending, then resolves with Ok
	assertEquals(
		isPending(parsing),
		true,
		"an asynchronous schema's parse should still be pending when parse returns",
	);

	assertEquals(
		await wait(parsing),
		outcome.Ok(Ok(INPUT * 2)),
		"an asynchronous schema's parse should settle as Ok once it resolves",
	);
});

Deno.test("parse settles an expected failure as Err", () => {
	/** An odd number, which the schema rejects. */
	const ODD = 3;

	// Given: a schema that rejects odd numbers
	const even = new Schema({
		parse: (input: number) => (input % 2 === 0 ? Ok(input) : Err("odd")),
	});

	// When: parsing an odd number
	const parsing = parse(even, { input: ODD, panics });

	// Then: the outcome is Ok of an Err, not a panic
	assertEquals(
		value(parsing),
		Some(outcome.Ok(Err("odd"))),
		"a parser's expected failure should settle as Ok of an Err, not Panicked",
	);
});

Deno.test("parse catches a panic in user code as Panicked", async (t) => {
	// Given: a bug, and a parse step that throws it
	const bug = new Panic({ message: "bug", cause: null });
	const throwing = (): Result<number, never> => {
		throw bug;
	};

	await t.step("a parser that throws", () => {
		// Given: a parser that throws, under a recording runtime
		const { panics, reported } = recordingPanics();
		const schema = new Schema({ parse: (_input: number) => throwing() });

		// When: parsing
		const parsing = parse(schema, { input: 1, panics });

		// Then: it settles synchronously as Panicked, reported once
		assertEquals(
			value(parsing),
			Some(outcome.Panicked(bug)),
			"a throwing parser should settle at once as Panicked with the thrown bug",
		);

		assertEquals(
			reported,
			[bug],
			"the runtime should report the bug exactly once",
		);
	});

	await t.step("a parser whose promise rejects", async () => {
		// Given: an async parser that rejects
		const { panics, reported } = recordingPanics();
		const schema = new Schema({
			parse: (_input: number): Promise<Result<number, never>> => {
				return Promise.reject(bug);
			},
		});

		// When: parsing
		const settled = await wait(parse(schema, { input: 1, panics }));

		// Then: the vow settles as Panicked, reported once
		assertEquals(
			settled,
			outcome.Panicked(bug),
			"a parser whose promise rejects should settle as Panicked with the rejection",
		);

		assertEquals(
			reported,
			[bug],
			"the runtime should report the rejection exactly once",
		);
	});

	await t.step("a mapping that throws after an async parse", async () => {
		// Given: a throwing map over an async schema
		const { panics, reported } = recordingPanics();
		const later = new Schema({
			parse: (input: number) => Promise.resolve(Ok(input)),
		});
		const mapped = map(later, () => throwing());

		// When: parsing
		const settled = await wait(parse(mapped, { input: 1, panics }));

		// Then: the vow still settles, as Panicked
		assertEquals(
			settled,
			outcome.Panicked(bug),
			"a mapping that throws after an async parse should settle as Panicked",
		);

		assertEquals(
			reported,
			[bug],
			"the runtime should report the mapping's bug exactly once",
		);
	});

	await t.step("a panic passes through the transforms after it", () => {
		// Given: a throwing parser, recovered with orElse and mapped
		const { panics } = recordingPanics();
		const schema = new Schema({ parse: (_input: number) => throwing() });
		const recovered = map(
			orElse(schema, () => Ok(0)),
			(n) => n + 1,
		);

		// When: parsing
		const parsing = parse(recovered, { input: 1, panics });

		// Then: orElse never sees the panic: it stays Panicked
		assertEquals(
			value(parsing),
			Some(outcome.Panicked(bug)),
			"a panic should pass through orElse and map untouched, as Panicked",
		);
	});
});

Deno.test("parse settles a foreign throw in user code as its wrapper, reported once", async (t) => {
	/** What the user code fails with: no Panic, and no identity. */
	const THROWN = "table not loaded";

	const failing: [
		kind: string,
		parser: () => Promise<Result<number, never>>,
	][] = [
		[
			"a parser that throws",
			() => {
				throw THROWN;
			},
		],
		["a parser whose promise rejects", () => Promise.reject(THROWN)],
	];

	for (const [kind, parser] of failing) {
		await t.step(kind, async () => {
			// Given: a schema mapped twice, under a recording runtime
			const { panics, reported } = recordingPanics();
			const schema = new Schema({ parse: (_input: number) => parser() });
			const mapped = map(
				map(schema, (n) => n + 1),
				(n) => n * 2,
			);

			// When: parsing
			const settled = await wait(parse(mapped, { input: 1, panics }));

			// Then: it settled with a Panic of the string, reported once
			const payload = outcome.unwrapPanicked(settled);

			assertInstanceOf(
				payload,
				Panic,
				"a foreign throw should settle as a Panic",
			);

			assertEquals(
				payload.cause,
				THROWN,
				"the panic's cause should be what the user code failed with",
			);

			assertEquals(
				reported,
				[payload],
				"a foreign throw should be reported once, through every boundary",
			);
		});
	}
});

/** Lets every pending callback of an abandoned parse run. */
function drain(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

// An unhandled rejection fails a test on every runtime the suite runs on, so
// draining after each abandoned parse proves none escapes.
Deno.test("parseSync reports an abandoned async parse's panic once, leaving no rejection behind", async (t) => {
	// Given: a schema that parses asynchronously
	const later = new Schema({
		parse: (input: number) => Promise.resolve(Ok(input)),
	});

	await t.step("a mapping that throws once the parse resumes", async () => {
		// Given: a throwing map over an async schema, under a recording runtime
		const { panics, reported } = recordingPanics();
		const bug = new Panic({ message: "mapping bug", cause: null });
		const mapped = map(later, (): number => {
			throw bug;
		});

		// When: parsing synchronously, then letting the abandoned parse run
		const result = parseSync(mapped, { input: 1, panics });
		await drain();

		// Then: the parse was async, and its panic was reported exactly once
		assertEquals(
			unionKinds(unwrapErr(result)),
			"UnexpectedAsyncParse",
			"parseSync over an async schema should fail with UnexpectedAsyncParse",
		);

		assertEquals(
			reported,
			[bug],
			"the abandoned parse's mapping bug should be reported exactly once",
		);
	});

	await t.step("a parser whose promise rejects", async () => {
		// Given: an async parser that rejects, under a recording runtime
		const { panics, reported } = recordingPanics();
		const bug = new Panic({ message: "async bug", cause: null });
		const rejecting = new Schema({
			parse: (_input: number): Promise<Result<number, never>> => {
				return Promise.reject(bug);
			},
		});

		// When: parsing synchronously, then letting the abandoned parse run
		const result = parseSync(rejecting, { input: 1, panics });
		await drain();

		// Then: the parse was async, and the rejection was reported exactly once
		assertEquals(
			unionKinds(unwrapErr(result)),
			"UnexpectedAsyncParse",
			"parseSync over a rejecting async parser should fail with UnexpectedAsyncParse",
		);

		assertEquals(
			reported,
			[bug],
			"the abandoned parse's rejection should be reported exactly once",
		);
	});

	await t.step("a synchronous panic beside async work", async () => {
		/** The message of the bug field b throws at once. */
		const SYNC_BUG = "sync bug";

		// Given: an object whose field a starts async work that will throw,
		// and whose field b throws now
		const { panics, reported } = recordingPanics();
		const laterBug = new Panic({ message: "mapping bug", cause: null });
		const both = object({
			shape: {
				a: map(later, (): number => {
					throw laterBug;
				}),
				b: new Schema({
					parse: (_input: number): Result<number, never> => {
						throw new RangeError(SYNC_BUG);
					},
				}),
			},
		});

		// When / Then: parseSync unwinds b's throw at once, to its waiting caller
		assertThrows(
			() => parseSync(both, { input: { a: 1, b: 1 }, panics }),
			RangeError,
			SYNC_BUG,
			"field b's synchronous throw should unwind out of parseSync unchanged",
		);

		// Then: field a's abandoned work resumes, and only its panic is reported
		await drain();

		assertEquals(
			reported,
			[laterBug],
			"only field a's abandoned panic should be reported, since b's unwound to its caller",
		);
	});
});

Deno.test("parseSync lets a panic unwind to its caller", () => {
	/** The message of the bug the parser throws. */
	const BUG = "bug";

	// Given: a parser that throws
	const schema = new Schema({
		parse: (_input: number): Result<number, never> => {
			throw new RangeError(BUG);
		},
	});

	// When / Then: parseSync throws the payload unchanged
	assertThrows(
		() => parseSync(schema, { input: 1, panics }),
		RangeError,
		BUG,
		"parseSync should rethrow a parser's panic unchanged",
	);
});

Deno.test("parseSync succeeds with synchronous schema", () => {
	/** The input the doubling schema parses. */
	const INPUT = 10;

	// Given: a synchronous schema
	const schema = new Schema({ parse: (input: number) => Ok(input * 2) });

	// When: parsing synchronously
	const result = parseSync(schema, { input: INPUT, panics });

	// Then: the result should be Ok
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		INPUT * 2,
		"parseSync over a synchronous schema should succeed with its output",
	);
});

Deno.test("parseSync fails with asynchronous schema", () => {
	// Given: an asynchronous schema
	const schema = new Schema({
		parse: (input: number) => Promise.resolve(Ok(input * 2)),
	});

	// When: parsing synchronously
	const result = parseSync(schema, { input: 10, panics });

	// Then: the result should be an UnexpectedAsyncParse error
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "parseSync over an async schema should fail");

	assertEquals(
		match(error)({
			UnexpectedAsyncParse: () => "async",
			ParseError: () => "parse",
		}),
		"async",
		"the failure should be UnexpectedAsyncParse, not a ParseError",
	);
});

Deno.test("parseSync wraps parse errors", () => {
	// Given: a schema that returns an error
	const schema = new Schema({
		parse: (_input: number) => Err(new TypeError()),
	});

	// When: parsing synchronously
	const result = parseSync(schema, { input: 10, panics });

	// Then: the error should be wrapped in ParseError
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "parseSync over a failing parser should fail");

	assertEquals(
		match(error)({
			UnexpectedAsyncParse: () => "async",
			ParseError: () => "parse",
		}),
		"parse",
		"the parser's error should come wrapped in ParseError",
	);
});

Deno.test("wait(parse(…)) gives a Promise of a synchronous schema's outcome", async () => {
	/** The input the doubling schema parses. */
	const INPUT = 10;

	// Given: a synchronous schema
	const schema = new Schema({ parse: (input: number) => Ok(input * 2) });

	// When: waiting for its parse
	const result = outcome.resume(
		await wait(parse(schema, { input: INPUT, panics })),
	);

	// Then: the result should be Ok
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		INPUT * 2,
		"waiting for a synchronous schema's parse should give its output",
	);
});

Deno.test("wait(parse(…)) gives a Promise of an asynchronous schema's outcome", async () => {
	/** The input the doubling schema parses. */
	const INPUT = 10;

	// Given: an asynchronous schema
	const schema = new Schema({
		parse: (input: number) => Promise.resolve(Ok(input * 2)),
	});

	// When: waiting for its parse
	const result = outcome.resume(
		await wait(parse(schema, { input: INPUT, panics })),
	);

	// Then: the result should be Ok
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		INPUT * 2,
		"waiting for an asynchronous schema's parse should give its output",
	);
});

Deno.test("map transforms successful results", () => {
	/** The input the identity schema parses. */
	const INPUT = 10;

	// Given: a schema that returns a number
	const schema = new Schema({ parse: (input: number) => Ok(input) });

	// When: mapping the output
	const mapped = map(schema, (n) => n * 2);
	const result = parseSync(mapped, { input: INPUT, panics });

	// Then: the output should be transformed
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		INPUT * 2,
		"map should apply its mapping to a successful output",
	);
});

Deno.test("map preserves errors", () => {
	// Given: a schema that returns an error
	const schema = new Schema({
		parse: (_input: number) => Err(new TypeError()),
	});

	// When: mapping the output
	const mapped = map(schema, (n: number) => n * 2);
	const result = parseSync(mapped, { input: 10, panics });

	// Then: the error should be preserved
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "a mapped schema should still fail when its inner fails");

	assertEquals(
		match(error)({
			UnexpectedAsyncParse: () => false,
			ParseError: () => true,
		}),
		true,
		"the inner schema's error should pass through map as a ParseError",
	);
});

Deno.test("mapErr transforms errors", () => {
	/** The message of the error the schema fails with. */
	const ORIGINAL = "original";

	// Given: a schema that returns a TypeError
	const schema = new Schema({
		parse: (_input: number) => Err(new TypeError(ORIGINAL)),
	});

	// When: mapping the error
	const mapped = mapErr(schema, (e) => new Error(`${e.message} transformed`));
	const result = parseSync(mapped, { input: 10, panics });

	// Then: the error should be transformed
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "a schema with mapErr should still fail");

	const innerError = match(error)({
		UnexpectedAsyncParse: () => null,
		ParseError: (e) => e,
	});

	assertEquals(
		innerError?.message,
		`${ORIGINAL} transformed`,
		"mapErr should replace the error with its mapping of it",
	);
});

Deno.test("pipe chains schemas together", () => {
	/** The input the first schema measures. */
	const WORD = "hello";

	// Given: two schemas
	const first = new Schema({ parse: (input: string) => Ok(input.length) });
	const second = new Schema({ parse: (input: number) => Ok(input * 2) });

	// When: piping them together
	const piped = pipe(first, second);
	const result = parseSync(piped, { input: WORD, panics });

	// Then: the output should be the chained result
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		WORD.length * 2,
		"the second schema should parse the first schema's output",
	);
});

Deno.test("pipe short-circuits on first error", () => {
	// Given: a schema that errors and a second schema
	const first = new Schema({ parse: (_input: string) => Err(new TypeError()) });
	const second = new Schema({ parse: (input: number) => Ok(input * 2) });

	// When: piping them together
	const piped = pipe(first, second);
	const result = parseSync(piped, { input: "hello", panics });

	// Then: the error should be propagated without running the second schema
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "a pipe should fail when its first schema fails");

	assertEquals(
		match(error)({
			UnexpectedAsyncParse: () => false,
			ParseError: () => true,
		}),
		true,
		"the first schema's error should be the pipe's ParseError",
	);
});

Deno.test("filter accepts values that pass the predicate", () => {
	/** A positive value, which passes the predicate. */
	const POSITIVE = 10;

	// Given: a schema and a type guard
	const schema = new Schema({ parse: (input: number) => Ok(input) });
	const isPositive = (n: number): n is number => n > 0;

	// When: filtering with the predicate
	const filtered = filter(schema, {
		error: () => new TypeError(),
		predicate: isPositive,
	});
	const result = parseSync(filtered, { input: POSITIVE, panics });

	// Then: the value should pass through
	assertEquals(
		match(result)({
			Ok: (v) => v,
			Err: () => -1,
		}),
		POSITIVE,
		"a value that passes the predicate should be the output, unchanged",
	);
});

Deno.test("filter rejects values that fail the predicate", () => {
	/** A negative value, which fails the predicate. */
	const NEGATIVE = -10;

	// Given: a schema and a type guard
	const schema = new Schema({ parse: (input: number) => Ok(input) });
	const isPositive = (n: number): n is number => n > 0;

	// When: filtering with the predicate on a negative value
	const filtered = filter(schema, {
		error: () => new TypeError(),
		predicate: isPositive,
	});
	const result = parseSync(filtered, { input: NEGATIVE, panics });

	// Then: the error should be returned
	const error = match(result)({
		Ok: () => null,
		Err: (e) => e,
	});

	assertExists(error, "a value that fails the predicate should fail the parse");

	assertEquals(
		match(error)({
			UnexpectedAsyncParse: () => false,
			ParseError: () => true,
		}),
		true,
		"the filter's error should come as a ParseError",
	);
});

Deno.test("filter builds its error from the rejected output", () => {
	/** A negative value, which fails the predicate. */
	const NEGATIVE = -10;

	// Given: a filter whose error records the output it was built from
	const schema = new Schema({
		parse: (input: number) => Ok<number, string>(input),
	});
	const filtered = filter(schema, {
		error: (n) => `${n} is not positive`,
		predicate: (n): n is number => n > 0,
	});

	// When: parsing a value that fails the predicate
	const result = parseSync(filtered, { input: NEGATIVE, panics });

	// Then: the error carries the rejected output
	assertEquals(
		union(unwrapErr(result)),
		`${NEGATIVE} is not positive`,
		"the filter's error should be built from the output it rejected",
	);
});

Deno.test("filter builds its error from the rejected output of an async schema", async () => {
	/** A negative value, which fails the predicate. */
	const NEGATIVE = -10;

	// Given: an async schema, filtered with an error that records its output
	const schema = new Schema({
		parse: (input: number) => Promise.resolve(Ok<number, string>(input)),
	});
	const filtered = filter(schema, {
		error: (n) => `${n} is not positive`,
		predicate: (n): n is number => n > 0,
	});

	// When: parsing a value that fails the predicate
	const result = outcome.resume(
		await wait(parse(filtered, { input: NEGATIVE, panics })),
	);

	// Then: the error carries the rejected output
	assertEquals(
		unwrapErr(result),
		`${NEGATIVE} is not positive`,
		"the filter's error should be built from the async output it rejected",
	);
});

Deno.test("filter does not build an error for an accepted output", async () => {
	/** A positive value the sync schema parses. */
	const SYNC_INPUT = 10;

	/** A positive value the async schema parses. */
	const ASYNC_INPUT = 20;

	// Given: sync and async schemas, filtered with an error builder that counts its calls
	const built: number[] = [];
	const options = {
		error: (n: number) => {
			built.push(n);
			return "not positive";
		},
		predicate: (n: number): n is number => n > 0,
	};
	const sync = filter(
		new Schema({ parse: (input: number) => Ok<number, string>(input) }),
		options,
	);
	const async = filter(
		new Schema({
			parse: (input: number) => Promise.resolve(Ok<number, string>(input)),
		}),
		options,
	);

	// When: parsing values that pass the predicate
	const syncResult = parseSync(sync, { input: SYNC_INPUT, panics });
	const asyncResult = outcome.resume(
		await wait(parse(async, { input: ASYNC_INPUT, panics })),
	);

	// Then: both pass through, and the error builder was never called
	assertEquals(
		unwrap(syncResult),
		SYNC_INPUT,
		"an accepted output of a sync schema should pass through the filter",
	);

	assertEquals(
		unwrap(asyncResult),
		ASYNC_INPUT,
		"an accepted output of an async schema should pass through the filter",
	);

	assertEquals(
		built,
		[],
		"the filter should never build an error for an accepted output",
	);
});

Deno.test("Input, Output, Infer and ErrorOf extract a schema's types", () => {
	// Given: a schema from strings to numbers failing with RangeError
	const schema = new Schema({
		parse: (input: string): Result<number, RangeError> => Ok(input.length),
	});
	type S = typeof schema;

	// When: extracting its type parameters

	// Then: each helper names the matching one
	assertType<IsExact<Input<S>, string>>(true);
	assertType<IsExact<Output<S>, number>>(true);
	assertType<IsExact<Infer<S>, number>>(true);
	assertType<IsExact<ErrorOf<S>, RangeError>>(true);
});

Deno.test("AnySchema accepts every schema", () => {
	/** How many unrelated schemas the test builds. */
	const SCHEMA_COUNT = 3;

	// Given: schemas with unrelated input, output and error types
	const schemas = [
		new Schema({ parse: (input: string) => Ok(input.length) }),
		new Schema({
			parse: (input: unknown) => Err(new TypeError(String(input))),
		}),
		map(new Schema({ parse: (input: number) => Ok(input) }), (n) => [n]),
	];

	// When: treating them as AnySchema
	const any: AnySchema[] = schemas;

	// Then: all of them are accepted
	assertEquals(
		any.length,
		SCHEMA_COUNT,
		"every schema should be kept as an AnySchema",
	);
});

/** Digit strings as numbers: the parser of {@linkcode digits}. */
function parseDigits(input: string): Result<number, "not digits"> {
	if (/^\d+$/.test(input)) {
		return Ok(Number(input));
	}

	return Err("not digits");
}

const digits = new Schema({ parse: parseDigits });
const laterDigits = new Schema({
	parse: (input: string) => {
		return Promise.resolve(parseDigits(input));
	},
});

/** The error a `parseSync` failure wraps, or `undefined` on success. */
function syncError<I, O, E>({
	schema,
	input,
}: {
	schema: Schema<I, O, E>;
	input: I;
}): unknown {
	return match(parseSync(schema, { input, panics }))({
		Ok: () => undefined,
		Err: (error) => union(error),
	});
}

Deno.test("andThen transforms a successful output into its Result", () => {
	/** An even digit string, which the halving accepts. */
	const EVEN = "42";

	// Given: digits, then a fallible halving of even numbers
	const halved = andThen(digits, (n) => {
		if (n % 2 === 0) {
			return Ok(n / 2);
		}

		return Err("odd");
	});

	// When: parsing an even, an odd and a non-digit input

	// Then: next's Ok and Err become the parse's, and self's error passes
	// through
	assertEquals(
		unwrap(parseSync(halved, { input: EVEN, panics })),
		Number(EVEN) / 2,
		"next's Ok should be the parse's output",
	);

	assertEquals(
		syncError({ schema: halved, input: "7" }),
		"odd",
		"next's Err should be the parse's error",
	);

	assertEquals(
		syncError({ schema: halved, input: "x" }),
		"not digits",
		"self's error should pass through without calling next",
	);

	assertEquals(
		unionKinds(parse(halved, { input: EVEN, panics })),
		"Resolved",
		"a sync self and a sync next should settle inside the call",
	);
});

Deno.test("andThen does not call next when self fails", () => {
	// Given: a next that records each call
	const calls: number[] = [];
	const chained = andThen(digits, (n) => {
		calls.push(n);
		return Ok(n);
	});

	// When: parsing an input self rejects
	parseSync(chained, { input: "x", panics });

	// Then: next never ran
	assertEquals(calls, [], "next should not run when self fails");
});

Deno.test("andThen with a promise is async, and parseSync reports it", async () => {
	/** A digit string both schemas accept. */
	const INPUT = "1";

	// Given: a next that resolves later, and a sync next on an async schema
	const fetched = andThen(digits, (n) => Promise.resolve(Ok(n + 1)));
	const afterAsync = andThen(laterDigits, (n) => Ok(n + 1));

	// When: parsing each

	// Then: both parses are pending, parseSync reports UnexpectedAsyncParse, and
	// waiting for the parse gives the chained result
	assertEquals(
		unionKinds(parse(fetched, { input: INPUT, panics })),
		"Pending",
		"a next that returns a promise should leave the parse pending",
	);

	assertEquals(
		unionKinds(parse(afterAsync, { input: INPUT, panics })),
		"Pending",
		"andThen over an async schema should leave the parse pending",
	);

	assertEquals(
		unionKinds(unwrapErr(parseSync(fetched, { input: INPUT, panics }))),
		"UnexpectedAsyncParse",
		"parseSync should report a next that returns a promise as UnexpectedAsyncParse",
	);

	assertEquals(
		unwrap(
			outcome.resume(await wait(parse(fetched, { input: INPUT, panics }))),
		),
		Number(INPUT) + 1,
		"waiting should give the async next's output",
	);

	assertEquals(
		unwrap(
			outcome.resume(await wait(parse(afterAsync, { input: INPUT, panics }))),
		),
		Number(INPUT) + 1,
		"waiting should give next's output over the async schema's",
	);

	assertEquals(
		unwrapErr(
			outcome.resume(await wait(parse(afterAsync, { input: "x", panics }))),
		),
		"not digits",
		"the async schema's error should pass through without calling next",
	);
});

Deno.test("andThen accepts enum's main Result from next", () => {
	/** A digit string whose doubling is the output. */
	const INPUT = "21";

	// Given: a next returning a main Result
	const chained = andThen(digits, (n) => main.Ok(n * 2));

	// When: parsing

	// Then: the main Result's value is the output
	assertEquals(
		unwrap(parseSync(chained, { input: INPUT, panics })),
		Number(INPUT) * 2,
		"a main Ok from next should be read as the output",
	);
});

Deno.test("law: andThen with an Ok-wrapping next equals map", () => {
	// Given: a mapping, applied through map and through andThen
	const double = (n: number): number => n * 2;
	const mapped = map(digits, double);
	const chained = andThen(digits, (n) => Ok(double(n)));

	// When: parsing valid and invalid inputs with both

	// Then: the results are equal
	for (const input of ["0", "21", "x", ""]) {
		assertEquals(
			parseSync(chained, { input, panics }),
			parseSync(mapped, { input, panics }),
			"andThen with an Ok-wrapping next should parse every input as map does",
		);
	}
});

Deno.test("andThen panics when next throws", () => {
	/** The message of the bug next throws. */
	const BUG = "bug";

	// Given: a next that throws
	const broken = andThen(digits, (): Result<number, never> => {
		throw new Error(BUG);
	});

	// When: parsing an input self accepts

	// Then: the throw is not caught
	assertThrows(
		() => parseSync(broken, { input: "1", panics }),
		Error,
		BUG,
		"a throw from next should unwind as a panic, not become an error",
	);
});

Deno.test("orElse replaces a failure with recover's Result", () => {
	/** A string that isn't digits, which self rejects. */
	const INVALID = "x";

	// Given: digits that fall back to 0, and digits that reword their error
	const lenient = orElse(digits, () => Ok(0));
	const reworded = orElse(digits, (error) => Err(`${error}!`));

	// When: parsing a valid and an invalid input

	// Then: a success passes through, and recover's Result replaces a failure
	assertEquals(
		unwrap(parseSync(lenient, { input: "7", panics })),
		7,
		"a success should pass through orElse unchanged",
	);

	assertEquals(
		unwrap(parseSync(lenient, { input: INVALID, panics })),
		0,
		"recover's Ok should replace a failure",
	);

	assertEquals(
		syncError({ schema: reworded, input: INVALID }),
		"not digits!",
		"recover's Err should replace the failure's error",
	);

	assertEquals(
		unionKinds(parse(lenient, { input: INVALID, panics })),
		"Resolved",
		"a sync recover should settle the parse inside the call",
	);
});

Deno.test("orElse does not call recover when self succeeds", () => {
	// Given: a recover that records each call
	const calls: string[] = [];
	const recovered = orElse(digits, (error) => {
		calls.push(error);
		return Ok(0);
	});

	// When: parsing an input self accepts
	parseSync(recovered, { input: "1", panics });

	// Then: recover never ran
	assertEquals(calls, [], "recover should not run when self succeeds");
});

Deno.test("orElse with a promise is async", async () => {
	/** A string that isn't digits, which self rejects. */
	const INVALID = "x";

	/** The value recover resolves with. */
	const FALLBACK = -1;

	// Given: a recover that resolves later
	const retried = orElse(digits, () => Promise.resolve(Ok(FALLBACK)));

	// When: parsing an input self rejects, and one it accepts

	// Then: the failing parse is pending and resolves recover's result, and the
	// successful one stays resolved
	assertEquals(
		unionKinds(parse(retried, { input: INVALID, panics })),
		"Pending",
		"a recover that returns a promise should leave a failing parse pending",
	);

	assertEquals(
		unwrap(
			outcome.resume(await wait(parse(retried, { input: INVALID, panics }))),
		),
		FALLBACK,
		"waiting should give the value recover resolved with",
	);

	assertEquals(
		unionKinds(parse(retried, { input: "1", panics })),
		"Resolved",
		"a successful parse should settle inside the call, never calling recover",
	);
});

Deno.test("inspect taps each successful output once, without changing it", async () => {
	/** A digit string the sync schema accepts. */
	const VALID = "1";

	/** A string the sync schema rejects. */
	const INVALID = "x";

	/** A digit string the async schema accepts. */
	const ASYNC_VALID = "2";

	// Given: sync and async schemas tapped by inspect
	const seen: number[] = [];
	const record = (n: number): void => {
		seen.push(n);
	};
	const syncTapped = inspect(digits, record);
	const asyncTapped = inspect(laterDigits, record);

	// When: parsing valid and invalid inputs
	const results = [
		parseSync(syncTapped, { input: VALID, panics }),
		parseSync(syncTapped, { input: INVALID, panics }),
	];
	const pending = wait(parse(asyncTapped, { input: ASYNC_VALID, panics }));
	const seenBeforeResolving = [...seen];
	const resolved = outcome.resume(await pending);
	outcome.resume(await wait(parse(asyncTapped, { input: "y", panics })));

	// Then: the tap ran once per success, after the async value was known, and
	// the results are those of the untapped schemas
	assertEquals(
		results,
		[
			parseSync(digits, { input: VALID, panics }),
			parseSync(digits, { input: INVALID, panics }),
		],
		"inspect should leave the sync results as the untapped schema's",
	);

	assertEquals(
		resolved,
		outcome.resume(
			await wait(parse(laterDigits, { input: ASYNC_VALID, panics })),
		),
		"inspect should leave the async result as the untapped schema's",
	);

	assertEquals(
		seenBeforeResolving,
		[Number(VALID)],
		"the tap should not see the async output before it resolves",
	);

	assertEquals(
		seen,
		[Number(VALID), Number(ASYNC_VALID)],
		"the tap should see each successful output once, and no failure",
	);
});

Deno.test("inspectErr taps each error once, without changing it", async () => {
	/** A digit string the sync schema accepts. */
	const VALID = "1";

	/** A string the sync schema rejects. */
	const INVALID = "x";

	/** A string the async schema rejects. */
	const ASYNC_INVALID = "y";

	/** The error digits fails with. */
	const NOT_DIGITS = "not digits";

	// Given: sync and async schemas tapped by inspectErr
	const seen: string[] = [];
	const record = (error: string): void => {
		seen.push(error);
	};
	const syncTapped = inspectErr(digits, record);
	const asyncTapped = inspectErr(laterDigits, record);

	// When: parsing valid and invalid inputs
	const results = [
		parseSync(syncTapped, { input: VALID, panics }),
		parseSync(syncTapped, { input: INVALID, panics }),
	];
	const pending = wait(parse(asyncTapped, { input: ASYNC_INVALID, panics }));
	const seenBeforeResolving = [...seen];
	const resolved = outcome.resume(await pending);
	outcome.resume(await wait(parse(asyncTapped, { input: "2", panics })));

	// Then: the tap ran once per failure, after the async error was known, and
	// the results are those of the untapped schemas
	assertEquals(
		results,
		[
			parseSync(digits, { input: VALID, panics }),
			parseSync(digits, { input: INVALID, panics }),
		],
		"inspectErr should leave the sync results as the untapped schema's",
	);

	assertEquals(
		resolved,
		outcome.resume(
			await wait(parse(laterDigits, { input: ASYNC_INVALID, panics })),
		),
		"inspectErr should leave the async result as the untapped schema's",
	);

	assertEquals(
		seenBeforeResolving,
		[NOT_DIGITS],
		"the tap should not see the async error before it resolves",
	);

	assertEquals(
		seen,
		[NOT_DIGITS, NOT_DIGITS],
		"the tap should see each error once, and no success",
	);
});

Deno.test("preprocess transforms the input before parsing", () => {
	// Given: digits that trim their input first
	const trimmed = preprocess(digits, (input: string) => input.trim());

	// When: parsing padded valid and invalid inputs

	// Then: digits parsed the trimmed input, synchronously
	assertEquals(
		unwrap(parseSync(trimmed, { input: " 42 ", panics })),
		42,
		"digits should parse the trimmed input",
	);

	assertEquals(
		syncError({ schema: trimmed, input: " x " }),
		"not digits",
		"a trimmed input digits rejects should fail with digits' error",
	);

	assertEquals(
		unionKinds(parse(trimmed, { input: "1", panics })),
		"Resolved",
		"a sync prepare should settle the parse inside the call",
	);
});

Deno.test("preprocess with a promise is async", async () => {
	/** The input prepare turns into a digit string. */
	const INPUT = 7;

	// Given: a prepare that resolves later
	const fetched = preprocess(digits, (input: number) => {
		return Promise.resolve(String(input));
	});

	// When: parsing

	// Then: the parse is pending and resolves the prepared input's result
	assertEquals(
		unionKinds(parse(fetched, { input: INPUT, panics })),
		"Pending",
		"a prepare that returns a promise should leave the parse pending",
	);

	assertEquals(
		unwrap(
			outcome.resume(await wait(parse(fetched, { input: INPUT, panics }))),
		),
		INPUT,
		"waiting should give digits' parse of the prepared input",
	);
});

Deno.test("law: preprocess with the identity equals the schema", () => {
	// Given: digits preprocessed with the identity
	const same = preprocess(digits, (input: string) => input);

	// When: parsing valid and invalid inputs with both

	// Then: the results are equal
	for (const input of ["0", "21", "x", ""]) {
		assertEquals(
			parseSync(same, { input, panics }),
			parseSync(digits, { input, panics }),
			"preprocess with the identity should parse every input as the schema does",
		);
	}
});

Deno.test("the Result-style transforms' types", () => {
	// Given: schemas built with each transform
	const chained = andThen(digits, (n) => {
		if (n > 0) {
			return Ok<string, "not positive">(String(n));
		}

		return Err<string, "not positive">("not positive");
	});
	const recovered = orElse(digits, () => Ok<number, "unrecoverable">(0));
	const tapped = inspect(digits, () => {});
	const tappedErr = inspectErr(digits, () => {});
	const prepared = preprocess(digits, (input: number) => String(input));

	// When: reading their types

	// Then: andThen adds next's error, orElse replaces the error, the taps
	// keep every type, and preprocess changes only the input
	assertType<IsExact<Output<typeof chained>, string>>(true);
	assertType<IsExact<ErrorOf<typeof chained>, "not digits" | "not positive">>(
		true,
	);
	assertType<IsExact<Output<typeof recovered>, number>>(true);
	assertType<IsExact<ErrorOf<typeof recovered>, "unrecoverable">>(true);
	assertType<
		IsExact<typeof tapped, typeof digits & TransformView<typeof digits>>
	>(true);
	assertType<
		IsExact<typeof tappedErr, typeof digits & TransformView<typeof digits>>
	>(true);
	assertType<IsExact<Input<typeof prepared>, number>>(true);
	assertType<IsExact<Output<typeof prepared>, number>>(true);
	assertType<IsExact<ErrorOf<typeof prepared>, "not digits">>(true);
});

Deno.test("every transform views the schema it parses with, and pipe both", () => {
	// Given: a schema, and one to pipe its output to
	const text = new Schema({
		parse: (input: string) => Ok<string, string>(input),
	});
	const length = new Schema({
		parse: (input: string) => Ok<number, string>(input.length),
	});

	// When: transforming it each way
	const transforms = [
		map(text, (value) => value),
		mapErr(text, (error) => error),
		filter(text, {
			error: (value) => value,
			predicate: (value): value is string => value !== "",
		}),
		andThen(text, (value) => Ok(value)),
		orElse(text, (error) => Err(error)),
		inspect(text, () => {}),
		inspectErr(text, () => {}),
		preprocess(text, (input: string) => input),
	];
	const piped = pipe(text, length);

	// Then: each .inner is the schema itself, and the pipe's .next is length
	for (const transform of transforms) {
		assertStrictEquals(
			transform.inner,
			text,
			"every transform's .inner should be the schema it wraps",
		);
	}

	assertStrictEquals(
		piped.inner,
		text,
		"the pipe's .inner should be the schema it parses with first",
	);

	assertStrictEquals(
		piped.next,
		length,
		"the pipe's .next should be the schema it parses the output with",
	);
	assertType<IsExact<typeof piped.next, typeof length>>(true);
});
