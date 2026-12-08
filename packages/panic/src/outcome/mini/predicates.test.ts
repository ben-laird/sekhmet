/**
 * The `Outcome` predicates: `isOk`, `isOkAnd`, `isPanicked` and
 * `isPanickedAnd`, which narrow to the variant they test.
 */

import { union } from "@sekhmet/enum/core/mini/exit";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic } from "@/src/mini/core.ts";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/predicates.ts";

Deno.test("isOk() and isPanicked() hold for exactly one variant", async (t) => {
	const cases: [string, Outcome<number>, [boolean, boolean]][] = [
		["Ok", Ok(1), [true, false]],
		["Panicked", Panicked("p"), [false, true]],
	];

	for (const [label, outcome, expected] of cases) {
		await t.step(label, () => {
			// Given: an Outcome of a known variant

			// When: checking every predicate
			const subject = [
				TestSubject.isOk(outcome),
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

Deno.test("isOk() and isPanicked() narrow variant and type parameters", async (t) => {
	await t.step("isOk", () => {
		// Given: an Outcome typed as any variant
		/** The value the Ok holds. */
		const VALUE = 1;

		const outcome: Outcome<number> = Ok(VALUE);

		// When: guarding on isOk
		assert(TestSubject.isOk(outcome), "isOk() should hold for an Ok");

		// Then: the value reads directly, and the payload is never
		const value = union(outcome);
		assertType<IsExact<typeof value, number>>(true);
		const widened: Outcome<number, boolean> = outcome;

		assertEquals(
			widened,
			Ok(VALUE),
			"a narrowed Ok should widen to any payload type, unchanged",
		);
	});

	await t.step("isPanicked", () => {
		// Given: an Outcome typed as any variant
		const outcome: Outcome<number, Error> = Panicked(new Error("p"));

		// When: guarding on isPanicked
		assert(
			TestSubject.isPanicked(outcome),
			"isPanicked() should hold for a Panicked",
		);

		// Then: the payload reads directly, and the value is never
		const payload = union(outcome);
		assertType<IsExact<typeof payload, Error>>(true);
		const widened: Outcome<boolean, Error> = outcome;

		assertEquals(
			widened,
			outcome,
			"a narrowed Panicked should widen to any value type, unchanged",
		);
	});
});

Deno.test("isOkAnd() requires an Ok and a passing predicate", () => {
	// Given: Ok values and a panic
	/** The value over which isBig holds. */
	const THRESHOLD = 40;

	/** The predicate's calls: one per Ok, none for the panic. */
	const OK_CALLS = 2;

	const big: Outcome<number> = Ok(42);
	const small: Outcome<number> = Ok(1);
	const bug: Outcome<number> = Panicked("p");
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

Deno.test("isPanickedAnd() narrows the payload with a type guard", () => {
	// Given: an Outcome whose payload is a Panic, typed as unknown
	/** The message of the Panic the Outcome holds. */
	const MESSAGE = "bad state";

	const outcome: Outcome<number> = Panicked(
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

	// Then: the payload is a Panic, and the Outcome fits Outcome<T, Panic>
	const payload = union(outcome);
	assertType<IsExact<typeof payload, Panic<unknown>>>(true);
	const narrowed: Outcome<number, Panic<unknown>> = outcome;

	assertEquals(
		payload.message,
		MESSAGE,
		"the narrowed payload should read as a Panic",
	);

	assertEquals(
		narrowed,
		outcome,
		"the narrowed Outcome should fit Outcome<T, Panic>, unchanged",
	);
});

Deno.test("isPanickedAnd() is false for a failing predicate or an Ok", () => {
	// Given: a non-Panic payload, and an Ok
	const text: Outcome<number> = Panicked("text");
	const returned: Outcome<number> = Ok(1);
	const isPanic = (p: unknown): boolean => p instanceof Panic;

	// When: checking both
	const subject = [
		TestSubject.isPanickedAnd(text, isPanic),
		TestSubject.isPanickedAnd(returned, isPanic),
	];

	// Then: neither holds
	assertFalse(
		subject[0],
		"isPanickedAnd() should not hold when the payload fails the predicate",
	);

	assertFalse(subject[1], "isPanickedAnd() should not hold for an Ok");
});
