import {
	code,
	issue,
	readIssue,
	render,
	value,
} from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import * as TestSubject from "@/src/result/mini/unwrap.ts";

Deno.test("expect() returns the Ok value", () => {
	// Given: Ok(1)

	// When: expecting it
	const subject = TestSubject.expect(Ok(1), "must be ok");

	// Then: the value
	assertEquals(subject, 1, "expect() should return an Ok's value");
});

Deno.test("expect() panics with the custom message on Err, and an issue holding the Result as cause", () => {
	// Given: an Err
	/** The caller's message expect() panics with. */
	const MESSAGE = "must be ok";

	/** The error the Err holds. */
	const ERROR = "e";

	const result: Result<number, string> = Err(ERROR);

	// When: expecting it
	const thrown = assertThrows(
		() => TestSubject.expect(result, MESSAGE),
		Panic,
		MESSAGE,
		"expect() should panic with the caller's message on an Err",
	);

	// Then: its cause is an issue saying an Ok was expected, holding the Result
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Ok"], actual: result, cause: ERROR },
		"the issue should hold the kind expected, the Err Result, and its error as the cause",
	);
});

Deno.test("unwrap() on an Err of an issue reports that issue in the panic's cause chain", () => {
	// Given: an Err whose error is itself an issue
	const notFound = issue({
		value: { path: "app.json" },
		code: "config/NotFound",
		message: "No config file.",
	});

	const result: Result<number, typeof notFound> = Err(notFound);

	// When: unwrapping it
	const thrown = assertThrows(
		() => TestSubject.unwrap(result),
		Panic,
		undefined,
		"unwrap() should panic on an Err",
	);

	// Then: rendering the cause, as a report does, reaches the Err's issue
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		render(cause),
		[
			"enum/UnexpectedVariant: Expected Ok, found Err.",
			"caused by config/NotFound: No config file.",
		].join("\n"),
		"the rendered chain should go on from the mismatch to the Err's issue",
	);
});

Deno.test("unwrap() returns Ok and throws a fixed message on Err", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok("v")
		/** The value the Ok holds. */
		const VALUE = "v";

		// When: unwrapping
		const subject = TestSubject.unwrap(Ok(VALUE));

		// Then: the value
		assertEquals(subject, VALUE, "unwrap() should return an Ok's value");
	});

	await t.step("Err", () => {
		// Given: an Err
		/** unwrap()'s fixed message for an Err. */
		const DEFAULT_MESSAGE = "Result unwrap failed!";

		const result: Result<number, string> = Err("e");

		// When: unwrapping

		// Then: it panics with the default message
		assertThrows(
			() => TestSubject.unwrap(result),
			Panic,
			DEFAULT_MESSAGE,
			"unwrap() should throw its fixed message on an Err",
		);
	});
});

Deno.test("expectErr() returns the Err value and throws on Ok", async (t) => {
	await t.step("Err", () => {
		// Given: Err("e")
		/** The error the Err holds. */
		const ERROR = "e";

		// When: expecting the error
		const subject = TestSubject.expectErr(Err(ERROR), "must fail");

		// Then: the error
		assertEquals(subject, ERROR, "expectErr() should return an Err's error");
	});

	await t.step("Ok", () => {
		// Given: an Ok
		/** The caller's message expectErr() throws with. */
		const MESSAGE = "must fail";

		const result: Result<number, string> = Ok(1);

		// When: expecting the error

		// Then: it panics with the custom message
		assertThrows(
			() => TestSubject.expectErr(result, MESSAGE),
			Panic,
			MESSAGE,
			"expectErr() should throw the caller's message on an Ok",
		);
	});
});

Deno.test("unwrapErr() returns Err and throws a fixed message on Ok", async (t) => {
	await t.step("Err", () => {
		// Given: Err(5)
		/** The error the Err holds. */
		const ERROR = 5;

		// When: unwrapping the error
		const subject = TestSubject.unwrapErr(Err(ERROR));

		// Then: the error
		assertEquals(subject, ERROR, "unwrapErr() should return an Err's error");
	});

	await t.step("Ok", () => {
		// Given: an Ok
		/** unwrapErr()'s fixed message for an Ok. */
		const DEFAULT_MESSAGE = "Result unwrap failed!";

		const result: Result<number, string> = Ok(1);

		// When: unwrapping the error

		// Then: it panics with the default message
		assertThrows(
			() => TestSubject.unwrapErr(result),
			Panic,
			DEFAULT_MESSAGE,
			"unwrapErr() should throw its fixed message on an Ok",
		);
	});
});

Deno.test("unwrapOr() laws", async (t) => {
	for (const value of [0, 1, -1, 42]) {
		await t.step(`unwrapOr(Ok(${value}), d) ≡ ${value}`, () => {
			// Given: an Ok and a default
			/** A default the Ok's value should win over. */
			const DEFAULT = 99;

			// When: unwrapping with the default
			const subject = TestSubject.unwrapOr(Ok(value), DEFAULT);

			// Then: the Ok value wins
			assertEquals(
				subject,
				value,
				`unwrapOr() should return Ok(${value})'s value, not the default`,
			);
		});
	}

	for (const fallback of [0, 1, -1, 42]) {
		await t.step(`unwrapOr(Err(e), ${fallback}) ≡ ${fallback}`, () => {
			// Given: an Err and a default
			const result: Result<number, string> = Err("e");

			// When: unwrapping with the default
			const subject = TestSubject.unwrapOr(result, fallback);

			// Then: the default wins
			assertEquals(
				subject,
				fallback,
				`unwrapOr() should return the default ${fallback} for an Err`,
			);
		});
	}
});

Deno.test("unwrapOrElse() computes the fallback from the error lazily", async (t) => {
	await t.step("Err", () => {
		// Given: Err("abc")
		/** The error the fallback derives its value from. */
		const ERROR = "abc";

		const result: Result<number, string> = Err(ERROR);

		// When: unwrapping with a fallback
		const subject = TestSubject.unwrapOrElse(result, (e) => e.length);

		// Then: the fallback derived from the error
		assertEquals(
			subject,
			ERROR.length,
			"unwrapOrElse() should return the fallback computed from the error",
		);
	});

	await t.step("Ok never calls the fallback", () => {
		// Given: an Ok and a tracking fallback
		/** The value the Ok holds. */
		const VALUE = 7;

		let called = false;

		// When: unwrapping with a fallback
		const subject = TestSubject.unwrapOrElse(Ok(VALUE), () => {
			called = true;
			return 0;
		});

		// Then: the Ok value, without consulting the fallback
		assertEquals(subject, VALUE, "unwrapOrElse() should return an Ok's value");

		assertFalse(called, "unwrapOrElse() should not call the fallback on an Ok");
	});
});
