import { assertEquals, assertRejects } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Err, Ok, type Result } from "./core.ts";
import { promiseResult } from "./promise.ts";

Deno.test("promiseResult() settles with the executor's outcome", async (t) => {
	await t.step("resolve gives Ok", async () => {
		// Given: an executor that resolves
		/** The value the executor resolves with. */
		const VALUE = 42;

		const promise = promiseResult<number, string>((resolve) => {
			resolve(VALUE);
		});

		// When: the promise settles
		const result = await promise;

		// Then: it holds Ok of the value
		assertEquals(
			result,
			Ok(VALUE),
			"a resolve should settle as Ok of its value",
		);
	});

	await t.step("reject gives Err, and the promise still fulfills", async () => {
		// Given: an executor that rejects
		/** The error the executor rejects with. */
		const ERROR = "nope";

		const promise = promiseResult<number, string>((_resolve, reject) => {
			reject(ERROR);
		});

		// When: the promise settles
		const result = await promise;

		// Then: it holds Err of the error
		assertEquals(
			result,
			Err(ERROR),
			"a reject should fulfill the promise with Err of its error",
		);
	});

	await t.step("a later resolve settles it", async () => {
		// Given: an executor that resolves asynchronously
		/** The value resolved after the executor returns. */
		const VALUE = "later";

		const promise = promiseResult<string, never>((resolve) => {
			setTimeout(() => resolve(VALUE), 0);
		});

		// When: the promise settles
		const result = await promise;

		// Then: it holds Ok of the later value
		assertEquals(
			result,
			Ok(VALUE),
			"a resolve after the executor returns should still settle the promise",
		);
	});

	await t.step("the executor runs at once", () => {
		// Given: a flag the executor sets
		let ran = false;

		// When: the promise is built
		void promiseResult(() => {
			ran = true;
		});

		// Then: the executor already ran
		assertEquals(
			ran,
			true,
			"the executor should run before promiseResult() returns",
		);
	});
});

Deno.test("promiseResult() keeps the first settlement", async (t) => {
	await t.step("a reject after a resolve is ignored", async () => {
		// Given: an executor that resolves, then rejects
		/** The value the first settlement resolves with. */
		const VALUE = 1;

		const promise = promiseResult<number, string>((resolve, reject) => {
			resolve(VALUE);
			reject("late");
		});

		// When: the promise settles
		const result = await promise;

		// Then: the resolve won
		assertEquals(
			result,
			Ok(VALUE),
			"a reject after a resolve should not change the settled Ok",
		);
	});

	await t.step("a resolve after a reject is ignored", async () => {
		// Given: an executor that rejects, then resolves
		/** The error the first settlement rejects with. */
		const ERROR = "first";

		const promise = promiseResult<number, string>((resolve, reject) => {
			reject(ERROR);
			resolve(1);
		});

		// When: the promise settles
		const result = await promise;

		// Then: the reject won
		assertEquals(
			result,
			Err(ERROR),
			"a resolve after a reject should not change the settled Err",
		);
	});
});

Deno.test("promiseResult() rejects when the executor throws", async (t) => {
	await t.step("a throw before settling rejects the promise", async () => {
		// Given: an executor that throws
		/** The message of the error the executor throws. */
		const MESSAGE = "panic";

		const promise = promiseResult<number, string>(() => {
			throw new Error(MESSAGE);
		});

		// When / Then: the promise rejects with the thrown error
		await assertRejects(
			() => promise,
			Error,
			MESSAGE,
			"an executor that throws before settling should reject the promise",
		);
	});

	await t.step("a throw after settling is ignored", async () => {
		// Given: an executor that resolves, then throws
		/** The value the executor resolves with before throwing. */
		const VALUE = 1;

		const promise = promiseResult<number, string>((resolve) => {
			resolve(VALUE);
			throw new Error("ignored");
		});

		// When: the promise settles
		const result = await promise;

		// Then: the resolve won
		assertEquals(
			result,
			Ok(VALUE),
			"a throw after a resolve should not change the settled Ok",
		);
	});
});

Deno.test("promiseResult() types its Result from its type arguments", () => {
	// Given: an executor with explicit types, and one without
	const typed = promiseResult<number, string>((resolve) => {
		resolve(1);
	});
	const untyped = promiseResult((resolve) => {
		resolve(1);
	});

	// When / Then: the explicit types are kept, and the rest are unknown
	assertType<IsExact<typeof typed, Promise<Result<number, string>>>>(true);
	assertType<IsExact<typeof untyped, Promise<Result<unknown, unknown>>>>(true);
});

Deno.test("promiseResult() rejects settling with the wrong type", () => {
	// Given: an executor typed for numbers and string errors
	void promiseResult<number, string>((resolve, reject) => {
		// When / Then: resolving with a string does not compile
		// @ts-expect-error resolve takes T, a number
		resolve("1");

		// When / Then: rejecting with a number does not compile
		// @ts-expect-error reject takes E, a string
		reject(1);
	});
});

Deno.test("promiseResult() rejects resolving with a thenable", () => {
	// Given: a promise, which promiseResult's resolve would not adopt
	const pending = Promise.resolve(1);

	// When / Then: a promised T leaves resolve uncallable
	void promiseResult<Promise<number>, string>((resolve) => {
		// @ts-expect-error resolve takes NotPromise<T>, never for a promise
		resolve(pending);
	});

	// Then: the awaited value resolves as usual
	void promiseResult<number, string>((resolve) => {
		void pending.then((value) => {
			resolve(value);
		});
	});
});

Deno.test("promiseResult() can't resolve with a caller's generic T", () => {
	// Given: a caller generic in the value it resolves with
	function later<T>(value: T): void {
		void promiseResult<T, string>((resolve) => {
			// When / Then: it can't prove T isn't a promise, so this doesn't compile
			// @ts-expect-error NotPromise<T> stays unresolved for a generic T
			resolve(value);
		});
	}

	// Then: a concrete T resolves as usual
	later(1);
	void promiseResult<number, string>((resolve) => resolve(1));
});

Deno.test("promiseResult() accepts a void-returning executor", async () => {
	// Given: an expression-bodied executor, as new Promise accepts
	/** The value the executor resolves with. */
	const VALUE = 1;

	const promise = promiseResult<number, string>((resolve) => resolve(VALUE));

	// When: the promise settles
	const result = await promise;

	// Then: it holds Ok of the value
	assertEquals(
		result,
		Ok(VALUE),
		"a void-returning executor should settle as Ok of its value",
	);
});

Deno.test("promiseResult() treats an async executor as new Promise does", async (t) => {
	await t.step("one that resolves after an await settles", async () => {
		// Given: an async executor resolving once a promise fulfills
		/** The value the awaited promise fulfills with. */
		const VALUE = 1;

		const promise = promiseResult<number, string>(async (resolve) => {
			resolve(await Promise.resolve(VALUE));
		});

		// When: the promise settles
		const result = await promise;

		// Then: it holds Ok of the value
		assertEquals(
			result,
			Ok(VALUE),
			"an async executor resolving after an await should settle as Ok",
		);
	});
});

Deno.test("promiseResult()'s promise is covariant in its Result", async () => {
	// Given: a narrow promised Result and a wide one
	/** The value both promises resolve with. */
	const VALUE = 1;

	const narrow = promiseResult<1, "e">((resolve) => {
		resolve(VALUE);
	});
	const wide = promiseResult<number, string>((resolve) => {
		resolve(VALUE);
	});

	// When / Then: widening is accepted
	const widened: Promise<Result<number, string>> = narrow;

	// Then: narrowing is rejected
	// @ts-expect-error a Result<number, string> is not a Result<1, "e">
	const narrowed: Promise<Result<1, "e">> = wide;

	// Then: widening still holds when checked after a rejection
	const widenedAgain: Promise<Result<unknown, unknown>> = narrow;
	const settled: unknown[] = await Promise.all([
		widened,
		narrowed,
		widenedAgain,
	]);

	assertEquals(
		settled,
		[Ok(VALUE), Ok(VALUE), Ok(VALUE)],
		"the narrow, narrowed and widened promises should settle as the same Ok",
	);
});
