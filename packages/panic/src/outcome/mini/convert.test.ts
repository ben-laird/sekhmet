import * as result from "@sekhmet/enum/result/mini/core";
import { code, message, value } from "@sekhmet/issue/issue/mini/accessors";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic } from "@/src/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/convert.ts";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";

Deno.test("fromResult() makes an Outcome with no panic in it", () => {
	// Given: an Ok and an Err Result
	/** The Ok Result's value. */
	const VALUE = 1;

	/** The Err Result's error. */
	const ERROR = "e";

	const results: result.Result<number, string>[] = [
		result.Ok(VALUE),
		result.Err(ERROR),
	];

	// When: converting each
	const subject = results.map(TestSubject.fromResult);

	// Then: each keeps its variant, and the payload type is never
	assertEquals(
		subject,
		[Ok(VALUE), Err(ERROR)],
		"each Result should become the Outcome variant of the same name",
	);
	assertType<IsExact<(typeof subject)[number], Outcome<number, string, never>>>(
		true,
	);
});

Deno.test("intoResult() converts an Outcome with no panic channel", () => {
	// Given: Outcomes whose payload type is never
	/** The Ok Outcome's value. */
	const VALUE = 1;

	/** The Err Outcome's error. */
	const ERROR = "e";

	const outcomes: Outcome<number, string, never>[] = [Ok(VALUE), Err(ERROR)];

	// When: converting each
	const subject = outcomes.map(TestSubject.intoResult);

	// Then: each is the matching Result
	assertEquals(
		subject,
		[result.Ok(VALUE), result.Err(ERROR)],
		"each Outcome should become the Result variant of the same name",
	);
});

Deno.test("panicResult() makes the payload the Result's error", () => {
	// Given: Outcomes whose error type is never, like a boundary's
	/** The Ok Outcome's value. */
	const VALUE = 1;

	/** The Panicked Outcome's payload. */
	const PAYLOAD = "p";

	const outcomes: Outcome<number, never, string>[] = [
		Ok(VALUE),
		Panicked(PAYLOAD),
	];

	// When: converting each
	const subject = outcomes.map(TestSubject.panicResult);

	// Then: Ok stays Ok, and the payload becomes Err
	assertEquals(
		subject,
		[result.Ok(VALUE), result.Err(PAYLOAD)],
		"Ok should stay Ok, and a panic's payload should become the Err",
	);
	assertType<IsExact<(typeof subject)[number], result.Result<number, string>>>(
		true,
	);
});

Deno.test("intoNested() puts Ok and Err inside and the payload outside", () => {
	// Given: an Outcome of each variant
	/** The Ok Outcome's value. */
	const VALUE = 1;

	/** The Err Outcome's error. */
	const ERROR = "e";

	/** The Panicked Outcome's payload. */
	const PAYLOAD = true;

	const outcomes: Outcome<number, string, boolean>[] = [
		Ok(VALUE),
		Err(ERROR),
		Panicked(PAYLOAD),
	];

	// When: converting each
	const subject = outcomes.map(TestSubject.intoNested);

	// Then: the two channels are nested the way JoinHandle::join nests them
	assertEquals(
		subject,
		[
			result.Ok(result.Ok(VALUE)),
			result.Ok(result.Err(ERROR)),
			result.Err(PAYLOAD),
		],
		"Ok and Err should nest inside an outer Ok, and the payload be the outer Err",
	);
	assertType<
		IsExact<
			(typeof subject)[number],
			result.Result<result.Result<number, string>, boolean>
		>
	>(true);
});

Deno.test("fromCaught() flattens a caught Result into the Outcome", () => {
	// Given: what a boundary catches around work that returns a Result
	/** The inner Ok Result's value. */
	const VALUE = 1;

	/** The inner Err Result's error. */
	const ERROR = "e";

	/** The Panicked Outcome's payload. */
	const PAYLOAD = true;

	const caught: Outcome<result.Result<number, string>, never, boolean>[] = [
		Ok(result.Ok(VALUE)),
		Ok(result.Err(ERROR)),
		Panicked(PAYLOAD),
	];

	// When: flattening each
	const subject = caught.map(TestSubject.fromCaught);

	// Then: the inner Result's channels become the Outcome's, and a panic stays one
	assertEquals(
		subject,
		[Ok(VALUE), Err(ERROR), Panicked(PAYLOAD)],
		"the inner Result's channels should become the Outcome's, and a panic stay one",
	);
	assertType<
		IsExact<(typeof subject)[number], Outcome<number, string, boolean>>
	>(true);
});

Deno.test("panicResult() and fromCaught() panic with an issue when handed an Err", async (t) => {
	/** The code of the issue the panic carries. */
	const CODE = "panic/RuledOutErr";

	/** The error the Err holds. */
	const ERROR = "not found";

	await t.step("panicResult", () => {
		// Given: an Err, which panicResult's type rules out
		const handled = Err(ERROR);

		// When: untyped code hands it over anyway
		const thrown = assertThrows(
			// @ts-expect-error: the type rules out an Err; untyped code can still pass one
			() => TestSubject.panicResult(handled),
			Panic,
			undefined,
			"panicResult should panic on an Err",
		);

		// Then: the panic is named after the issue that causes it
		assertEquals(
			thrown.name,
			`Panic (${CODE})`,
			"the panic should be named after its issue's code",
		);

		const cause = readIssue(thrown.cause);

		assertEquals(
			cause === undefined ? undefined : [code(cause), value(cause)],
			[CODE, { conversion: "panicResult", error: ERROR }],
			"the cause should be the issue holding the conversion and the error",
		);

		assertEquals(
			[thrown.message, cause === undefined ? undefined : message(cause)],
			[
				`panicResult got an Err, which its type rules out: ${ERROR}`,
				"A conversion whose type rules out an Err got one.",
			],
			"the panic's message should name the error; the issue's stays stable",
		);
	});

	await t.step("an error that can't be made a string", () => {
		// Given: errors that String() throws on: no prototype, and a
		// toString that throws
		const errors: unknown[] = [
			Object.create(null),
			{
				toString: (): never => {
					throw new Error("no text here");
				},
			},
		];

		// When: each is handed to panicResult inside an Err
		const thrown = errors.map((error) => {
			try {
				// @ts-expect-error: the type rules out an Err; untyped code can still pass one
				TestSubject.panicResult(Err(error));
			} catch (caught: unknown) {
				return caught;
			}
			return undefined;
		});

		// Then: each still panics with the issue, never a TypeError or the throw
		assertEquals(
			thrown.map((caught) => caught instanceof Panic && caught.name),
			[`Panic (${CODE})`, `Panic (${CODE})`],
			"a hostile error should still make a Panic with the issue",
		);
	});

	await t.step("fromCaught", () => {
		// Given: an Err, which fromCaught's type rules out
		const handled = Err(ERROR);

		// When: untyped code hands it over anyway
		const thrown = assertThrows(
			// @ts-expect-error: the type rules out an Err; untyped code can still pass one
			() => TestSubject.fromCaught(handled),
			Panic,
			undefined,
			"fromCaught should panic on an Err",
		);

		// Then: the cause is the same issue, naming fromCaught
		const cause = readIssue(thrown.cause);

		assertEquals(
			cause === undefined ? undefined : [code(cause), value(cause)],
			[CODE, { conversion: "fromCaught", error: ERROR }],
			"the cause should be the issue holding the conversion and the error",
		);
	});
});
