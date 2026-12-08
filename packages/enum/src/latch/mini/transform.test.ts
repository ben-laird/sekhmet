import { assertEquals, assertFalse, assertStrictEquals } from "@std/assert";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";
import * as TestSubject from "@/src/latch/mini/transform.ts";
import { None, Some } from "@/src/option/mini/core.ts";
import { Err, Ok } from "@/src/result/mini/core.ts";

const SAMPLES: Latch<number, string>[] = [
	Active(0),
	Active(5),
	Active(-2),
	Inactive(""),
	Inactive("off"),
];

Deno.test("active() and inactive() project each variant into an Option", async (t) => {
	await t.step("Active", () => {
		// Given: Active(1)
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 1;

		const latch: Latch<number, string> = Active(ACTIVE_VALUE);

		// When: projecting both sides
		const a = TestSubject.active(latch);
		const i = TestSubject.inactive(latch);

		// Then: only the active side is Some
		assertEquals(
			a,
			Some(ACTIVE_VALUE),
			"active() should project an Active latch's value as Some",
		);

		assertEquals(
			i,
			None(),
			"inactive() should project an Active latch as None",
		);
	});

	await t.step("Inactive", () => {
		// Given: Inactive("off")
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);

		// When: projecting both sides
		const a = TestSubject.active(latch);
		const i = TestSubject.inactive(latch);

		// Then: only the inactive side is Some
		assertEquals(
			a,
			None(),
			"active() should project an Inactive latch as None",
		);

		assertEquals(
			i,
			Some(INACTIVE_VALUE),
			"inactive() should project an Inactive latch's value as Some",
		);
	});
});

Deno.test("toResult() maps Active to Ok and Inactive to Err", async (t) => {
	await t.step("Active", () => {
		// Given: Active(1)
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 1;

		// When: converting
		const subject = TestSubject.toResult(Active(ACTIVE_VALUE));

		// Then: Ok(1)
		assertEquals(
			subject,
			Ok(ACTIVE_VALUE),
			"an Active latch should convert to Ok of its value",
		);
	});

	await t.step("Inactive", () => {
		// Given: Inactive("off")
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		// When: converting
		const subject = TestSubject.toResult(Inactive(INACTIVE_VALUE));

		// Then: Err("off")
		assertEquals(
			subject,
			Err(INACTIVE_VALUE),
			"an Inactive latch should convert to Err of its value",
		);
	});
});

Deno.test("map() transforms Active and preserves Inactive", async (t) => {
	await t.step("Active", () => {
		// Given: Active(2)

		// When: mapping
		const subject = TestSubject.map(Active(2), (n) => n * 10);

		// Then: Active(20)
		assertEquals(
			subject,
			Active(20),
			"map() should apply the mapping to an Active latch's value",
		);
	});

	await t.step("Inactive never calls the mapping", () => {
		// Given: an Inactive latch and a tracking mapping
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);
		let called = false;

		// When: mapping
		const subject = TestSubject.map(latch, (n) => {
			called = true;
			return n;
		});

		// Then: the latch passes through
		assertEquals(
			subject,
			Inactive(INACTIVE_VALUE),
			"map() should pass an Inactive latch through unchanged",
		);

		assertFalse(called, "map() should not call the mapping on Inactive");
	});
});

Deno.test("map() obeys the functor laws", async (t) => {
	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	await t.step("identity", () => {
		for (const [index, l] of SAMPLES.entries()) {
			// Given: a latch l

			// When: mapping with identity
			const subject = TestSubject.map(l, (x) => x);

			// Then: l is unchanged
			assertEquals(
				subject,
				l,
				`mapping sample ${index} with identity should leave it unchanged`,
			);
		}
	});

	await t.step("composition", () => {
		for (const [index, l] of SAMPLES.entries()) {
			// Given: a latch l

			// When: mapping in two steps versus once
			const twoSteps = TestSubject.map(TestSubject.map(l, f), g);
			const oneStep = TestSubject.map(l, (x) => g(f(x)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				`mapping sample ${index} by f then g should equal mapping by their composition`,
			);
		}
	});
});

Deno.test("mapInactive() obeys the functor laws on the inactive channel", async (t) => {
	const f = (s: string) => s.length;
	const g = (n: number) => n * 2;

	await t.step("transforms Inactive only", () => {
		// Given: one latch of each variant
		/** The value the Active latch holds, which mapInactive() leaves alone. */
		const ACTIVE_VALUE = 1;

		// When: mapping the inactive side
		const fromInactive = TestSubject.mapInactive(Inactive("abc"), f);
		const fromActive = TestSubject.mapInactive(Active(ACTIVE_VALUE), f);

		// Then: only Inactive changes
		assertEquals(
			fromInactive,
			Inactive(3),
			"mapInactive() should apply the mapping to an Inactive latch's value",
		);

		assertEquals(
			fromActive,
			Active(ACTIVE_VALUE),
			"mapInactive() should pass an Active latch through unchanged",
		);
	});

	await t.step("identity", () => {
		for (const [index, l] of SAMPLES.entries()) {
			// Given: a latch l

			// When: mapping the inactive side with identity
			const subject = TestSubject.mapInactive(l, (x) => x);

			// Then: l is unchanged
			assertEquals(
				subject,
				l,
				`mapInactive() of sample ${index} with identity should leave it unchanged`,
			);
		}
	});

	await t.step("composition", () => {
		for (const [index, l] of SAMPLES.entries()) {
			// Given: a latch l

			// When: mapping in two steps versus once
			const twoSteps = TestSubject.mapInactive(
				TestSubject.mapInactive(l, f),
				g,
			);
			const oneStep = TestSubject.mapInactive(l, (x) => g(f(x)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				`mapInactive() of sample ${index} by f then g should equal mapping by their composition`,
			);
		}
	});
});

Deno.test("mapOr() maps Active or falls back to the default", async (t) => {
	await t.step("Active", () => {
		// Given: Active(3)

		// When: mapping with a default
		const subject = TestSubject.mapOr(Active(3), 0, (n) => n * n);

		// Then: the mapped value
		assertEquals(
			subject,
			9,
			"mapOr() should map an Active latch's value, ignoring the default",
		);
	});

	await t.step("Inactive", () => {
		// Given: an Inactive latch
		/** The default mapOr() falls back to on Inactive. */
		const DEFAULT = -1;

		const latch: Latch<number, string> = Inactive("off");

		// When: mapping with a default
		const subject = TestSubject.mapOr(latch, DEFAULT, (n) => n);

		// Then: the default
		assertEquals(
			subject,
			DEFAULT,
			"mapOr() should return the default for an Inactive latch",
		);
	});
});

Deno.test("mapOrElse() folds each variant with its own mapping", async (t) => {
	const describe = (l: Latch<number, string>) => {
		return TestSubject.mapOrElse(
			l,
			(n) => `active:${n}`,
			(s) => `inactive:${s}`,
		);
	};

	await t.step("Active", () => {
		// Given: Active(4)

		// When: folding
		const subject = describe(Active(4));

		// Then: the active arm was used
		assertEquals(
			subject,
			"active:4",
			"mapOrElse() should fold an Active latch with the active mapping",
		);
	});

	await t.step("Inactive", () => {
		// Given: Inactive("off")

		// When: folding
		const subject = describe(Inactive("off"));

		// Then: the inactive arm was used
		assertEquals(
			subject,
			"inactive:off",
			"mapOrElse() should fold an Inactive latch with the inactive mapping",
		);
	});
});

Deno.test("inspect() observes Active values and returns the latch", async (t) => {
	await t.step("Active", () => {
		// Given: Active(5) and a recorder
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = 5;

		const latch: Latch<number, string> = Active(ACTIVE_VALUE);
		const seen: number[] = [];

		// When: inspecting
		const subject = TestSubject.inspect(latch, (n) => seen.push(n));

		// Then: the value was observed and the same latch is returned
		assertEquals(
			seen,
			[ACTIVE_VALUE],
			"inspect() should observe an Active latch's value once",
		);

		assertStrictEquals(
			subject,
			latch,
			"inspect() should return the same latch it was given",
		);
	});

	await t.step("Inactive", () => {
		// Given: Inactive("off") and a recorder
		const latch: Latch<number, string> = Inactive("off");
		const seen: number[] = [];

		// When: inspecting
		const subject = TestSubject.inspect(latch, (n) => seen.push(n));

		// Then: nothing was observed
		assertEquals(
			seen,
			[],
			"inspect() should observe nothing on an Inactive latch",
		);

		assertStrictEquals(
			subject,
			latch,
			"inspect() should return the same latch it was given",
		);
	});
});

Deno.test("inspectInactive() observes Inactive values and returns the latch", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("off") and a recorder
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);
		const seen: string[] = [];

		// When: inspecting the inactive side
		const subject = TestSubject.inspectInactive(latch, (s) => seen.push(s));

		// Then: the value was observed and the same latch is returned
		assertEquals(
			seen,
			[INACTIVE_VALUE],
			"inspectInactive() should observe an Inactive latch's value once",
		);

		assertStrictEquals(
			subject,
			latch,
			"inspectInactive() should return the same latch it was given",
		);
	});

	await t.step("Active", () => {
		// Given: Active(1) and a recorder
		const latch: Latch<number, string> = Active(1);
		const seen: string[] = [];

		// When: inspecting the inactive side
		TestSubject.inspectInactive(latch, (s) => seen.push(s));

		// Then: nothing was observed
		assertEquals(
			seen,
			[],
			"inspectInactive() should observe nothing on an Active latch",
		);
	});
});

Deno.test("iter() and iterInactive() yield the matching side once", () => {
	for (const [index, l] of SAMPLES.entries()) {
		// Given: a latch l

		// When: collecting both iterators
		const actives = [...TestSubject.iter(l)];
		const inactives = [...TestSubject.iterInactive(l)];

		// Then: exactly one side yields a single element, matching the projection
		assertEquals(
			actives.length + inactives.length,
			1,
			`exactly one of iter() and iterInactive() should yield for sample ${index}`,
		);

		assertEquals(
			TestSubject.active(l),
			actives.length === 1 ? Some(actives[0]) : None(),
			`iter() of sample ${index} should yield what active() projects`,
		);

		assertEquals(
			TestSubject.inactive(l),
			inactives.length === 1 ? Some(inactives[0]) : None(),
			`iterInactive() of sample ${index} should yield what inactive() projects`,
		);
	}
});
