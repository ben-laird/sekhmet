import { assertEquals, assertFalse } from "@std/assert";
import * as TestSubject from "@/src/latch/mini/combinators.ts";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";

const SAMPLES: Latch<number, string>[] = [
	Active(0),
	Active(3),
	Active(-8),
	Inactive(""),
	Inactive("off"),
];

Deno.test("and() returns the second latch only when the first is Active", async (t) => {
	await t.step("Active and Active", () => {
		// Given: two Active latches
		/** The second latch's active value. */
		const SECOND_VALUE = "two";

		// When: combining with and()
		const subject = TestSubject.and(Active(1), Active(SECOND_VALUE));

		// Then: the second
		assertEquals(
			subject,
			Active(SECOND_VALUE),
			"and() of two Active latches should return the second",
		);
	});

	await t.step("Active and Inactive", () => {
		// Given: Active then Inactive
		/** The second latch's inactive value. */
		const SECOND_VALUE = "late";

		// When: combining with and()
		const subject = TestSubject.and(Active(1), Inactive(SECOND_VALUE));

		// Then: the second
		assertEquals(
			subject,
			Inactive(SECOND_VALUE),
			"and() after an Active latch should return the second, even when Inactive",
		);
	});

	await t.step("Inactive and anything", () => {
		// Given: Inactive then Active
		/** The first latch's inactive value. */
		const FIRST_VALUE = "early";

		const first: Latch<number, string> = Inactive(FIRST_VALUE);

		// When: combining with and()
		const subject = TestSubject.and(first, Active("two"));

		// Then: the first inactive value short-circuits
		assertEquals(
			subject,
			Inactive(FIRST_VALUE),
			"and() should short-circuit on an Inactive first latch",
		);
	});
});

Deno.test("andThen() chains on Active and short-circuits on Inactive", async (t) => {
	await t.step("Active", () => {
		// Given: Active(4)

		// When: chaining
		const subject = TestSubject.andThen(Active(4), (n) => Active(n + 1));

		// Then: the chained latch
		assertEquals(
			subject,
			Active(5),
			"andThen() should return the continuation's latch for an Active one",
		);
	});

	await t.step("Inactive never calls the continuation", () => {
		// Given: an Inactive latch and a tracking continuation
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		const first: Latch<number, string> = Inactive(INACTIVE_VALUE);
		let called = false;

		// When: chaining
		const subject = TestSubject.andThen(first, (n) => {
			called = true;
			return Active(n);
		});

		// Then: the latch passes through
		assertEquals(
			subject,
			Inactive(INACTIVE_VALUE),
			"andThen() should pass an Inactive latch through",
		);

		assertFalse(
			called,
			"andThen() should not call the continuation on Inactive",
		);
	});
});

Deno.test("andThen() obeys the monad laws (Active as unit)", async (t) => {
	const f = (n: number): Latch<number, string> => {
		if (n >= 0) {
			return Active(n * 2);
		}
		return Inactive("negative");
	};
	const g = (n: number): Latch<number, string> => {
		if (n < 5) {
			return Active(n + 1);
		}
		return Inactive("big");
	};

	await t.step("left identity: andThen(Active(a), f) ≡ f(a)", () => {
		for (const a of [0, 1, -1, 3, 10]) {
			// Given: a plain value a

			// When: lifting then chaining f
			const subject = TestSubject.andThen(Active(a), f);

			// Then: it equals f(a)
			assertEquals(
				subject,
				f(a),
				`chaining f onto Active(${a}) should equal f(${a})`,
			);
		}
	});

	await t.step("right identity: andThen(m, Active) ≡ m", () => {
		for (const [index, m] of SAMPLES.entries()) {
			// Given: a latch m

			// When: chaining with Active
			const subject = TestSubject.andThen(m, Active);

			// Then: m is unchanged
			assertEquals(
				subject,
				m,
				`chaining Active onto sample ${index} should leave it unchanged`,
			);
		}
	});

	await t.step("associativity", () => {
		for (const [index, m] of SAMPLES.entries()) {
			// Given: a latch m and continuations f, g

			// When: associating left versus right
			const left = TestSubject.andThen(TestSubject.andThen(m, f), g);
			const right = TestSubject.andThen(m, (x) => TestSubject.andThen(f(x), g));

			// Then: both agree
			assertEquals(
				left,
				right,
				`chaining f then g onto sample ${index} should not depend on grouping`,
			);
		}
	});
});

Deno.test("or() returns the first Active, else the fallback", async (t) => {
	await t.step("Active or anything", () => {
		// Given: Active first
		/** The first latch's active value. */
		const FIRST_VALUE = 1;

		// When: combining with or()
		const subject = TestSubject.or(Active(FIRST_VALUE), Active(2));

		// Then: the first
		assertEquals(
			subject,
			Active(FIRST_VALUE),
			"or() should return an Active first latch",
		);
	});

	await t.step("Inactive or fallback", () => {
		// Given: Inactive first
		/** The fallback latch's inactive value. */
		const FALLBACK_VALUE = 0;

		const first: Latch<number, string> = Inactive("off");

		// When: combining with or()
		const subject = TestSubject.or(first, Inactive(FALLBACK_VALUE));

		// Then: the fallback
		assertEquals(
			subject,
			Inactive(FALLBACK_VALUE),
			"or() after an Inactive latch should return the fallback",
		);
	});
});

Deno.test("orElse() recovers on Inactive and short-circuits on Active", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("abc")
		const first: Latch<number, string> = Inactive("abc");

		// When: recovering
		const subject = TestSubject.orElse(first, (s) => Active(s.length));

		// Then: the recovered latch
		assertEquals(
			subject,
			Active(3),
			"orElse() should return the recovery's latch for an Inactive one",
		);
	});

	await t.step("Active never calls the recovery", () => {
		// Given: an Active latch and a tracking recovery
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 1;

		let called = false;

		// When: recovering
		const subject = TestSubject.orElse(Active(ACTIVE_VALUE), () => {
			called = true;
			return Active(0);
		});

		// Then: the latch passes through
		assertEquals(
			subject,
			Active(ACTIVE_VALUE),
			"orElse() should pass an Active latch through",
		);

		assertFalse(called, "orElse() should not call the recovery on Active");
	});
});

Deno.test("orElse() obeys the monad laws on the inactive channel (Inactive as unit)", async (t) => {
	const f = (s: string): Latch<number, string> => {
		if (s === "") {
			return Active(0);
		}
		return Inactive(`${s}!`);
	};
	const g = (s: string): Latch<number, string> => {
		if (s.length > 3) {
			return Active(s.length);
		}
		return Inactive(s.toUpperCase());
	};

	await t.step("left identity", () => {
		for (const s of ["", "a", "off"]) {
			// Given: an inactive value s

			// When: lifting then recovering with f
			const subject = TestSubject.orElse(Inactive(s), f);

			// Then: it equals f(s)
			assertEquals(
				subject,
				f(s),
				`recovering Inactive("${s}") with f should equal f("${s}")`,
			);
		}
	});

	await t.step("right identity", () => {
		for (const [index, m] of SAMPLES.entries()) {
			// Given: a latch m

			// When: recovering with Inactive
			const subject = TestSubject.orElse(m, Inactive);

			// Then: m is unchanged
			assertEquals(
				subject,
				m,
				`recovering sample ${index} with Inactive should leave it unchanged`,
			);
		}
	});

	await t.step("associativity", () => {
		for (const [index, m] of SAMPLES.entries()) {
			// Given: a latch m and recoveries f, g

			// When: associating left versus right
			const left = TestSubject.orElse(TestSubject.orElse(m, f), g);
			const right = TestSubject.orElse(m, (s) => TestSubject.orElse(f(s), g));

			// Then: both agree
			assertEquals(
				left,
				right,
				`recovering sample ${index} with f then g should not depend on grouping`,
			);
		}
	});
});

Deno.test("unwrapOr() laws", async (t) => {
	await t.step("unwrapOr(Active(a), d) ≡ a", () => {
		/** A default that no active value in the cases equals. */
		const DEFAULT = 99;

		for (const a of [0, 1, -1]) {
			// Given: an Active latch and a default

			// When: unwrapping with the default
			const subject = TestSubject.unwrapOr(Active(a), DEFAULT);

			// Then: the active value wins
			assertEquals(
				subject,
				a,
				`unwrapOr() of Active(${a}) should return ${a}, not the default`,
			);
		}
	});

	await t.step("unwrapOr(Inactive(i), d) ≡ d", () => {
		for (const d of [0, 1, -1]) {
			// Given: an Inactive latch and a default
			const latch: Latch<number, string> = Inactive("off");

			// When: unwrapping with the default
			const subject = TestSubject.unwrapOr(latch, d);

			// Then: the default wins
			assertEquals(
				subject,
				d,
				`unwrapOr() of an Inactive latch should return the default ${d}`,
			);
		}
	});
});

Deno.test("unwrapOrElse() derives the fallback from the inactive value lazily", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("abc")
		const latch: Latch<number, string> = Inactive("abc");

		// When: unwrapping with a fallback
		const subject = TestSubject.unwrapOrElse(latch, (s) => s.length);

		// Then: the derived fallback
		assertEquals(
			subject,
			3,
			"unwrapOrElse() should derive the fallback from the inactive value",
		);
	});

	await t.step("Active never calls the fallback", () => {
		// Given: an Active latch and a tracking fallback
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 7;

		let called = false;

		// When: unwrapping with a fallback
		const subject = TestSubject.unwrapOrElse(Active(ACTIVE_VALUE), () => {
			called = true;
			return 0;
		});

		// Then: the active value
		assertEquals(
			subject,
			ACTIVE_VALUE,
			"unwrapOrElse() should return an Active latch's value",
		);

		assertFalse(
			called,
			"unwrapOrElse() should not call the fallback on Active",
		);
	});
});
