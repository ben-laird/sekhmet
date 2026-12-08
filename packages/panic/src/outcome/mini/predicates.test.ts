import { union } from "@sekhmet/enum/core/mini/exit";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic } from "@/src/mini/core.ts";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/predicates.ts";

Deno.test("isOk(), isErr() and isPanicked() hold for exactly one variant", async (t) => {
	const cases: [
		string,
		Outcome<number, string>,
		[boolean, boolean, boolean],
	][] = [
		["Ok", Ok(1), [true, false, false]],
		["Err", Err("e"), [false, true, false]],
		["Panicked", Panicked("p"), [false, false, true]],
	];

	for (const [label, outcome, expected] of cases) {
		await t.step(label, () => {
			// Given: an Outcome of a known variant

			// When: checking every predicate
			const subject = [
				TestSubject.isOk(outcome),
				TestSubject.isErr(outcome),
				TestSubject.isPanicked(outcome),
			];

			// Then: exactly the matching one holds
			assertEquals(
				subject,
				expected,
				"exactly the predicate for the Outcome's variant should hold",
			);
		});
	}
});

Deno.test("isOk(), isErr() and isPanicked() narrow variant and type parameters", async (t) => {
	await t.step("isOk", () => {
		// Given: an Outcome typed as any variant
		/** The value the Ok holds. */
		const VALUE = 1;

		const outcome: Outcome<number, string> = Ok(VALUE);

		// When: guarding on isOk
		assert(TestSubject.isOk(outcome), "isOk() should hold for an Ok");

		// Then: the value reads directly, and the other channels are never
		const value = union(outcome);
		assertType<IsExact<typeof value, number>>(true);
		const widened: Outcome<number, boolean, never> = outcome;

		assertEquals(
			widened,
			Ok(VALUE),
			"a narrowed Ok should widen to any error type, unchanged",
		);
	});

	await t.step("isErr", () => {
		// Given: an Outcome typed as any variant
		/** The error the Err holds. */
		const ERROR = "e";

		const outcome: Outcome<number, string> = Err(ERROR);

		// When: guarding on isErr
		assert(TestSubject.isErr(outcome), "isErr() should hold for an Err");

		// Then: the error reads directly, and the other channels are never
		const error = union(outcome);
		assertType<IsExact<typeof error, string>>(true);
		const widened: Outcome<boolean, string, never> = outcome;

		assertEquals(
			widened,
			Err(ERROR),
			"a narrowed Err should widen to any value type, unchanged",
		);
	});

	await t.step("isPanicked", () => {
		// Given: an Outcome typed as any variant
		const outcome: Outcome<number, string, Error> = Panicked(new Error("p"));

		// When: guarding on isPanicked
		assert(
			TestSubject.isPanicked(outcome),
			"isPanicked() should hold for a Panicked",
		);

		// Then: the payload reads directly, and the other channels are never
		const payload = union(outcome);
		assertType<IsExact<typeof payload, Error>>(true);
		const widened: Outcome<boolean, boolean, Error> = outcome;

		assertEquals(
			widened,
			outcome,
			"a narrowed Panicked should widen to any value and error types, unchanged",
		);
	});
});

Deno.test("isOkAnd() and isErrAnd() require the variant and a passing predicate", async (t) => {
	await t.step("isOkAnd", () => {
		// Given: Ok values and a panic
		/** The value over which isBig holds. */
		const THRESHOLD = 40;

		/** The predicate's calls: one per Ok, none for the panic. */
		const OK_CALLS = 2;

		const big: Outcome<number, string> = Ok(42);
		const small: Outcome<number, string> = Ok(1);
		const bug: Outcome<number, string> = Panicked("p");
		let calls = 0;
		const isBig = (n: number): boolean => {
			calls++;
			return n > THRESHOLD;
		};

		// When: checking each
		const subject = [big, small, bug].map((o) => TestSubject.isOkAnd(o, isBig));

		// Then: only the passing Ok holds, and the panic never reaches the predicate
		assertEquals(
			subject,
			[true, false, false],
			"isOkAnd() should hold only for an Ok whose value passes",
		);

		assertEquals(
			calls,
			OK_CALLS,
			"the predicate should run for each Ok and never for the panic",
		);
	});

	await t.step("isErrAnd", () => {
		// Given: Err values and a panic
		/** The prefix a passing error starts with. */
		const PREFIX = "not";

		const notFound: Outcome<number, string> = Err("not found");
		const timeout: Outcome<number, string> = Err("timeout");
		const bug: Outcome<number, string> = Panicked("not a string error");

		// When: checking each
		const subject = [notFound, timeout, bug].map((o) => {
			return TestSubject.isErrAnd(o, (e) => e.startsWith(PREFIX));
		});

		// Then: only the passing Err holds, never the panic
		assertEquals(
			subject,
			[true, false, false],
			"isErrAnd() should hold only for an Err whose error passes, never a panic",
		);
	});
});

Deno.test("isPanickedAnd() narrows the payload with a type guard", () => {
	// Given: an Outcome whose payload is a Panic, typed as unknown
	/** The message of the Panic the Outcome holds. */
	const MESSAGE = "bad state";

	const outcome: Outcome<number, string> = Panicked(
		new Panic({ message: MESSAGE, cause: null }),
	);

	// When: guarding with a Panic type guard
	assert(
		TestSubject.isPanickedAnd(
			outcome,
			(p): p is Panic<unknown> => p instanceof Panic,
		),
		"isPanickedAnd() should hold for a Panicked whose payload passes the guard",
	);

	// Then: the payload is a Panic, and the Outcome fits Outcome<T, E, Panic>
	const payload = union(outcome);
	assertType<IsExact<typeof payload, Panic<unknown>>>(true);
	const narrowed: Outcome<number, string, Panic<unknown>> = outcome;

	assertEquals(
		payload.message,
		MESSAGE,
		"the narrowed payload should read as a Panic",
	);

	assertEquals(
		narrowed,
		outcome,
		"the narrowed Outcome should fit Outcome<T, E, Panic>, unchanged",
	);
});

Deno.test("isPanickedAnd() is false for a failing predicate or another variant", () => {
	// Given: a non-Panic payload, and an Err
	const text: Outcome<number, string> = Panicked("text");
	const failed: Outcome<number, string> = Err("e");
	const isPanic = (p: unknown): boolean => p instanceof Panic;

	// When: checking both
	const subject = [
		TestSubject.isPanickedAnd(text, isPanic),
		TestSubject.isPanickedAnd(failed, isPanic),
	];

	// Then: neither holds
	assertFalse(
		subject[0],
		"isPanickedAnd() should not hold when the payload fails the predicate",
	);

	assertFalse(subject[1], "isPanickedAnd() should not hold for an Err");
});
