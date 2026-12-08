import { assert, assertEquals, assertFalse, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match, union } from "@/src/core/mini/exit.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import * as TestSubject from "@/src/result/mini/predicates.ts";

Deno.test("isOk() and isErr() are complementary", async (t) => {
	const cases: [string, Result<number, string>, boolean][] = [
		["Ok", Ok(1), true],
		["Err", Err("e"), false],
	];

	for (const [label, result, expectOk] of cases) {
		await t.step(label, () => {
			// Given: a Result of a known variant

			// When: checking both predicates
			const ok = TestSubject.isOk(result);
			const err = TestSubject.isErr(result);

			// Then: exactly one holds
			assertEquals(
				ok,
				expectOk,
				`isOk() should hold exactly when the ${label} is Ok`,
			);

			assertEquals(
				err,
				!expectOk,
				`isErr() should hold exactly when isOk() does not, for the ${label}`,
			);
		});
	}
});

Deno.test("isOkAnd() requires Ok and a passing predicate", async (t) => {
	await t.step("Ok and predicate passes", () => {
		// Given: Ok(42)
		/** The bound a value must exceed to pass the predicate. */
		const LIMIT = 40;

		/** A value over {@linkcode LIMIT}. */
		const OVER = 42;

		const result = Ok(OVER);

		// When: checking with a passing predicate
		const subject = TestSubject.isOkAnd(result, (n) => n > LIMIT);

		// Then: true
		assert(subject, "isOkAnd() should hold for an Ok whose value passes");
	});

	await t.step("Ok and predicate fails", () => {
		// Given: Ok(1)
		/** The bound a value must exceed to pass the predicate. */
		const LIMIT = 40;

		const result = Ok(1);

		// When: checking with a failing predicate
		const subject = TestSubject.isOkAnd(result, (n) => n > LIMIT);

		// Then: false
		assertFalse(
			subject,
			"isOkAnd() should not hold for an Ok whose value fails",
		);
	});

	await t.step("Err never calls the predicate", () => {
		// Given: an Err and a tracking predicate
		const result: Result<number, string> = Err("e");
		let called = false;

		// When: checking it
		const subject = TestSubject.isOkAnd(result, () => {
			called = true;
			return true;
		});

		// Then: false, and the predicate was not consulted
		assertFalse(subject, "isOkAnd() should not hold for an Err");

		assertFalse(called, "isOkAnd() should not call the predicate on an Err");
	});

	await t.step("type guard narrows the value", () => {
		// Given: an Ok of unknown
		const result: Result<unknown, never> = Ok("hello");

		// When: checking with a string guard
		const subject = TestSubject.isOkAnd(
			result,
			(v): v is string => typeof v === "string",
		);

		// Then: true
		assert(subject, "isOkAnd() should hold for an Ok its type guard accepts");
	});
});

Deno.test("isErrAnd() requires Err and a passing predicate", async (t) => {
	await t.step("Err and predicate passes", () => {
		// Given: an Err with a matching message
		/** The message the predicate looks for. */
		const MESSAGE = "Not found";

		const result = Err(new Error(MESSAGE));

		// When: checking with a passing predicate
		const subject = TestSubject.isErrAnd(result, (e) => {
			return e.message.includes(MESSAGE);
		});

		// Then: true
		assert(subject, "isErrAnd() should hold for an Err whose error passes");
	});

	await t.step("Err and predicate fails", () => {
		// Given: an Err with another message
		/** The message the predicate looks for. */
		const MESSAGE = "Not found";

		const result = Err(new Error("Timeout"));

		// When: checking with the same predicate
		const subject = TestSubject.isErrAnd(result, (e) => {
			return e.message.includes(MESSAGE);
		});

		// Then: false
		assertFalse(
			subject,
			"isErrAnd() should not hold for an Err whose error fails",
		);
	});

	await t.step("Ok never calls the predicate", () => {
		// Given: an Ok and a tracking predicate
		const result: Result<number, string> = Ok(1);
		let called = false;

		// When: checking it
		const subject = TestSubject.isErrAnd(result, () => {
			called = true;
			return true;
		});

		// Then: false, and the predicate was not consulted
		assertFalse(subject, "isErrAnd() should not hold for an Ok");

		assertFalse(called, "isErrAnd() should not call the predicate on an Ok");
	});
});

Deno.test("isOk() narrows to the Ok variant and to Result<T, never>", async (t) => {
	await t.step("a match after the guard needs only the Ok arm", () => {
		// Given: a Result typed as either variant
		/** The value the Ok holds. */
		const VALUE = 42;

		const result: Result<number, string> = Ok(VALUE);

		// When: guarding it with isOk()
		if (TestSubject.isOk(result)) {
			// Then: only the Ok arm is required, and the payload is exactly T
			const value = union(result);
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(
				match(result)({ Ok: (n) => n + 1 }),
				VALUE + 1,
				"a match with only an Ok arm should run it on the narrowed Ok",
			);
		} else {
			unreachable("isOk() should hold for an Ok");
		}
	});

	await t.step("an unguarded match needs the Err arm too", () => {
		// Given: a Result typed as either variant
		/** The value the Ok holds. */
		const VALUE = 42;

		const result: Result<number, string> = Ok(VALUE);

		// When: matching it with only an Ok arm
		// @ts-expect-error: the Err arm is missing
		const value = match(result)({ Ok: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			VALUE,
			"the rejected match should still run the Ok arm at runtime",
		);
	});

	await t.step("the guarded result fits a Result with any error type", () => {
		// Given: a Result typed as either variant
		/** The value the Ok holds. */
		const VALUE = 42;

		const result: Result<number, string> = Ok(VALUE);

		// When: guarding it with isOk()
		if (TestSubject.isOk(result)) {
			// Then: it is assignable to a Result with an unrelated error type
			const other: Result<number, Error> = result;

			assertEquals(
				other,
				Ok(VALUE),
				"the narrowed Ok should be the same Ok under another error type",
			);
		} else {
			unreachable("isOk() should hold for an Ok");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Result typed as either variant
		const result: Result<number, string> = Err("bad");

		// When: the guard fails
		if (TestSubject.isOk(result)) {
			unreachable("isOk() should not hold for an Err");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<number, string>>>(true);
		}
	});
});

Deno.test("isOkAnd() narrows to Ok and the value to the guarded type", async (t) => {
	await t.step("a type-guard predicate narrows the value", () => {
		// Given: a Result whose value may be a string or a number
		/** The string the Ok holds. */
		const VALUE = "hello";

		const result: Result<string | number, Error> = Ok(VALUE);

		// When: guarding it with a guard for strings
		if (
			TestSubject.isOkAnd(result, (v): v is string => typeof v === "string")
		) {
			// Then: only the Ok arm is required, and the value is a string
			const value = union(result);
			assertType<IsExact<typeof value, string>>(true);

			assertEquals(
				match(result)({ Ok: (v) => v.toUpperCase() }),
				VALUE.toUpperCase(),
				"a match with only an Ok arm should run it on the narrowed string",
			);
		} else {
			unreachable("isOkAnd() should hold for an Ok holding a string");
		}
	});

	await t.step("a boolean predicate keeps the value type", () => {
		// Given: a Result whose value may be a string or a number
		const result: Result<string | number, Error> = Ok(42);

		// When: guarding it with a boolean predicate
		if (TestSubject.isOkAnd(result, (v) => v !== "")) {
			// Then: the value type is unchanged
			const value = union(result);
			assertType<IsExact<typeof value, string | number>>(true);
		} else {
			unreachable("isOkAnd() should hold for an Ok passing its predicate");
		}
	});

	await t.step("an unguarded match needs the Err arm too", () => {
		// Given: a Result typed as either variant
		/** What the lone Ok arm returns. */
		const ARM_RESULT = 0;

		const result: Result<string | number, Error> = Ok("hello");

		// When: matching it with only an Ok arm
		// @ts-expect-error: the Err arm is missing
		const value = match(result)({ Ok: () => ARM_RESULT });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ARM_RESULT,
			"the rejected match should still run the Ok arm at runtime",
		);
	});

	await t.step("the guarded result is a Result<U, never>", () => {
		// Given: a Result whose value may be a string or a number
		/** The string the Ok holds. */
		const VALUE = "hello";

		const result: Result<string | number, Error> = Ok(VALUE);

		// When: guarding it with a guard for strings
		if (
			TestSubject.isOkAnd(result, (v): v is string => typeof v === "string")
		) {
			// Then: it fits a Result of the guarded value and any error type
			const narrowed: Result<string, boolean> = result;

			assertEquals(
				narrowed,
				Ok(VALUE),
				"the narrowed Ok should be the same Ok under the guarded type",
			);
		} else {
			unreachable("isOkAnd() should hold for an Ok holding a string");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Result holding a number
		const result: Result<string | number, Error> = Ok(42);

		// When: the string guard fails
		if (
			TestSubject.isOkAnd(result, (v): v is string => typeof v === "string")
		) {
			unreachable("isOkAnd() should not hold for an Ok holding a number");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<string | number, Error>>>(true);
		}
	});
});

Deno.test("isErr() narrows to the Err variant and to Result<never, E>", async (t) => {
	await t.step("a match after the guard needs only the Err arm", () => {
		// Given: a Result typed as either variant
		/** The error the Err holds. */
		const ERROR = "bad";

		const result: Result<number, string> = Err(ERROR);

		// When: guarding it with isErr()
		if (TestSubject.isErr(result)) {
			// Then: only the Err arm is required, and the error is exactly E
			const error = union(result);
			assertType<IsExact<typeof error, string>>(true);

			assertEquals(
				match(result)({ Err: (e) => e.length }),
				ERROR.length,
				"a match with only an Err arm should run it on the narrowed Err",
			);
		} else {
			unreachable("isErr() should hold for an Err");
		}
	});

	await t.step("an unguarded match needs the Ok arm too", () => {
		// Given: a Result typed as either variant
		/** The error the Err holds. */
		const ERROR = "bad";

		const result: Result<number, string> = Err(ERROR);

		// When: matching it with only an Err arm
		// @ts-expect-error: the Ok arm is missing
		const value = match(result)({ Err: (e: string) => e.length });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ERROR.length,
			"the rejected match should still run the Err arm at runtime",
		);
	});

	await t.step("the guarded result fits a Result with any value type", () => {
		// Given: a Result typed as either variant
		/** The error the Err holds. */
		const ERROR = "bad";

		const result: Result<number, string> = Err(ERROR);

		// When: guarding it with isErr()
		if (TestSubject.isErr(result)) {
			// Then: it is assignable to a Result with an unrelated value type
			const other: Result<boolean, string> = result;

			assertEquals(
				other,
				Err(ERROR),
				"the narrowed Err should be the same Err under another value type",
			);
		} else {
			unreachable("isErr() should hold for an Err");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Result typed as either variant
		const result: Result<number, string> = Ok(42);

		// When: the guard fails
		if (TestSubject.isErr(result)) {
			unreachable("isErr() should not hold for an Ok");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<number, string>>>(true);
		}
	});
});

Deno.test("isErrAnd() narrows to Err and the error to the guarded type", async (t) => {
	type NetworkError = { code: number };
	const isNetworkError = (e: Error | NetworkError): e is NetworkError => {
		return "code" in e;
	};

	await t.step("a type-guard predicate narrows the error", () => {
		// Given: a Result whose error is a union
		/** The network error's status code. */
		const CODE = 404;

		const result: Result<string, Error | NetworkError> = Err({ code: CODE });

		// When: guarding it with a type-guard predicate
		if (TestSubject.isErrAnd(result, isNetworkError)) {
			// Then: only the Err arm is required, and the error is a NetworkError
			const error = union(result);
			assertType<IsExact<typeof error, NetworkError>>(true);

			assertEquals(
				match(result)({ Err: (e) => e.code }),
				CODE,
				"a match with only an Err arm should run it on the narrowed NetworkError",
			);
		} else {
			unreachable("isErrAnd() should hold for an Err holding a NetworkError");
		}
	});

	await t.step("a boolean predicate keeps the error type", () => {
		// Given: a Result with a non-union error
		/** The message the predicate looks for. */
		const MESSAGE = "Not found";

		const result: Result<number, Error> = Err(new Error(MESSAGE));

		// When: guarding it with a plain boolean predicate
		if (TestSubject.isErrAnd(result, (e) => e.message === MESSAGE)) {
			// Then: it narrows to Err, keeping the error type
			const error = union(result);
			assertType<IsExact<typeof error, Error>>(true);
		} else {
			unreachable("isErrAnd() should hold for an Err passing its predicate");
		}
	});

	await t.step("an unguarded match needs the Ok arm too", () => {
		// Given: a Result whose error is a union
		/** What the lone Err arm returns. */
		const ARM_RESULT = 0;

		const result: Result<string, Error | NetworkError> = Err({ code: 404 });

		// When: matching it with only an Err arm
		// @ts-expect-error: the Ok arm is missing
		const value = match(result)({ Err: () => ARM_RESULT });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ARM_RESULT,
			"the rejected match should still run the Err arm at runtime",
		);
	});

	await t.step("the guarded result is a Result<never, F>", () => {
		// Given: a Result whose error is a union
		/** The network error's status code. */
		const CODE = 404;

		const result: Result<string, Error | NetworkError> = Err({ code: CODE });

		// When: guarding it with a type-guard predicate
		if (TestSubject.isErrAnd(result, isNetworkError)) {
			// Then: it fits a Result of any value type and the guarded error
			const narrowed: Result<boolean, NetworkError> = result;

			assertEquals(
				narrowed,
				Err({ code: CODE }),
				"the narrowed Err should be the same Err under the guarded type",
			);
		} else {
			unreachable("isErrAnd() should hold for an Err holding a NetworkError");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a Result holding an Error
		const result: Result<string, Error | NetworkError> = Err(new Error("x"));

		// When: the NetworkError guard fails
		if (TestSubject.isErrAnd(result, isNetworkError)) {
			unreachable("isErrAnd() should not hold for an Err holding an Error");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<string, Error | NetworkError>>>(
				true,
			);
		}
	});
});
