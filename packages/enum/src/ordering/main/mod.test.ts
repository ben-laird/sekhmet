import { assertEquals, assertInstanceOf, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import {
	compareNumbers,
	compareStrings,
	Equal,
	Greater,
	Less,
	Ordering,
} from "./mod.ts";

Deno.test("Ordering methods chain on main comparisons", () => {
	// Given: two comparisons, the first a tie
	/** The age both sides share, so the first comparison ties. */
	const SHARED_AGE = 30;

	/** The left-hand tie-breaker, sorting after {@linkcode SECOND_NAME}. */
	const FIRST_NAME = "b";

	/** The right-hand tie-breaker, sorting before {@linkcode FIRST_NAME}. */
	const SECOND_NAME = "a";

	const byAge = compareNumbers(SHARED_AGE, SHARED_AGE);

	// When: breaking the tie with a second comparison and reversing it
	const ordering = byAge
		.andThen(compareStrings(FIRST_NAME, SECOND_NAME))
		.reverse();
	// {}

	// Then: the chain is a main Ordering with the expected sign
	assertInstanceOf(
		ordering,
		Ordering,
		"a chain of main methods should stay a main Ordering",
	);

	assertEquals(
		ordering.isLt(),
		true,
		"the reversed Greater tie-breaker should read as less than",
	);

	assertEquals(
		ordering.toNumber(),
		-1,
		"the reversed Greater tie-breaker should convert to -1",
	);
});

Deno.test("main Ordering is an instance of mini Ordering and mini Enum", () => {
	// Given: a main Equal
	const ordering = Equal();

	// When: checking it against the mini classes
	const classes = [
		ordering instanceof Ordering,
		ordering instanceof mini.Ordering,
		ordering instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Ordering should also be a mini Ordering and a mini Enum",
	);

	assertEquals(
		mini.isEq(ordering),
		true,
		"a mini predicate should accept a main Equal",
	);
});

Deno.test("main isLt() narrows to Less and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Less arm alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Less arm returns. */
			const LESS_LABEL = "lt";

			const ordering: Ordering = Less();

			// When: guarding it with isLt()
			if (ordering.isLt()) {
				// Then: only the Less arm is required, and its methods still chain
				const value = coreMini.match(ordering)({ Less: () => LESS_LABEL });

				assertEquals(
					value,
					LESS_LABEL,
					"the guarded Less ordering should take its Less arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Greater(),
					"the guarded Less ordering should still reverse to Greater",
				);
			} else {
				unreachable("a Less ordering should pass the isLt() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Less arm returns. */
		const LESS_LABEL = "lt";

		const ordering: Ordering = Less();

		// When: matching it with only the Less arm
		// @ts-expect-error: the Equal and Greater arms are missing
		const value = coreMini.match(ordering)({ Less: () => LESS_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			LESS_LABEL,
			"the Less ordering should still take its Less arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Greater();

		// When: the guard fails
		if (ordering.isLt()) {
			unreachable("a Greater ordering should fail the isLt() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("main isEq() narrows to Equal and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Equal arm alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Equal arm returns. */
			const EQUAL_LABEL = "eq";

			const ordering: Ordering = Equal();

			// When: guarding it with isEq()
			if (ordering.isEq()) {
				// Then: only the Equal arm is required, and its methods still chain
				const value = coreMini.match(ordering)({ Equal: () => EQUAL_LABEL });

				assertEquals(
					value,
					EQUAL_LABEL,
					"the guarded Equal ordering should take its Equal arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Equal(),
					"the guarded Equal ordering should still reverse to Equal",
				);
			} else {
				unreachable("an Equal ordering should pass the isEq() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Equal arm returns. */
		const EQUAL_LABEL = "eq";

		const ordering: Ordering = Equal();

		// When: matching it with only the Equal arm
		// @ts-expect-error: the Less and Greater arms are missing
		const value = coreMini.match(ordering)({ Equal: () => EQUAL_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			EQUAL_LABEL,
			"the Equal ordering should still take its Equal arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: the guard fails
		if (ordering.isEq()) {
			unreachable("a Less ordering should fail the isEq() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("main isGt() narrows to Greater and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Greater arm alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Greater arm returns. */
			const GREATER_LABEL = "gt";

			const ordering: Ordering = Greater();

			// When: guarding it with isGt()
			if (ordering.isGt()) {
				// Then: only the Greater arm is required, and its methods still chain
				const value = coreMini.match(ordering)({
					Greater: () => GREATER_LABEL,
				});

				assertEquals(
					value,
					GREATER_LABEL,
					"the guarded Greater ordering should take its Greater arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Less(),
					"the guarded Greater ordering should still reverse to Less",
				);
			} else {
				unreachable("a Greater ordering should pass the isGt() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Greater();

		// When: matching it with only the Greater arm
		// @ts-expect-error: the Less and Equal arms are missing
		const value = coreMini.match(ordering)({ Greater: () => GREATER_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			GREATER_LABEL,
			"the Greater ordering should still take its Greater arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: the guard fails
		if (ordering.isGt()) {
			unreachable("an Equal ordering should fail the isGt() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("main isNe() narrows to Less or Greater and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Less or Greater arms alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Less arm returns, the arm the ordering takes. */
			const LESS_LABEL = "lt";

			/** What the Greater arm returns. */
			const GREATER_LABEL = "gt";

			const ordering: Ordering = Less();

			// When: guarding it with isNe()
			if (ordering.isNe()) {
				// Then: only the Less or Greater arms are required, and its methods still chain
				const value = coreMini.match(ordering)({
					Less: () => LESS_LABEL,
					Greater: () => GREATER_LABEL,
				});

				assertEquals(
					value,
					LESS_LABEL,
					"the guarded Less ordering should take its Less arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Greater(),
					"the guarded Less ordering should still reverse to Greater",
				);
			} else {
				unreachable("a Less ordering should pass the isNe() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Less arm returns, the arm the ordering takes. */
		const LESS_LABEL = "lt";

		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Less();

		// When: matching it with only the Less or Greater arms
		// @ts-expect-error: the Equal arm is missing
		const value = coreMini.match(ordering)({
			Less: () => LESS_LABEL,
			Greater: () => GREATER_LABEL,
		});

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			LESS_LABEL,
			"the Less ordering should still take its Less arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: the guard fails
		if (ordering.isNe()) {
			unreachable("an Equal ordering should fail the isNe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("main isLe() narrows to Less or Equal and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Less or Equal arms alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Less arm returns. */
			const LESS_LABEL = "lt";

			/** What the Equal arm returns, the arm the ordering takes. */
			const EQUAL_LABEL = "eq";

			const ordering: Ordering = Equal();

			// When: guarding it with isLe()
			if (ordering.isLe()) {
				// Then: only the Less or Equal arms are required, and its methods still chain
				const value = coreMini.match(ordering)({
					Less: () => LESS_LABEL,
					Equal: () => EQUAL_LABEL,
				});

				assertEquals(
					value,
					EQUAL_LABEL,
					"the guarded Equal ordering should take its Equal arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Equal(),
					"the guarded Equal ordering should still reverse to Equal",
				);
			} else {
				unreachable("an Equal ordering should pass the isLe() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Less arm returns. */
		const LESS_LABEL = "lt";

		/** What the Equal arm returns, the arm the ordering takes. */
		const EQUAL_LABEL = "eq";

		const ordering: Ordering = Equal();

		// When: matching it with only the Less or Equal arms
		// @ts-expect-error: the Greater arm is missing
		const value = coreMini.match(ordering)({
			Less: () => LESS_LABEL,
			Equal: () => EQUAL_LABEL,
		});

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			EQUAL_LABEL,
			"the Equal ordering should still take its Equal arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Greater();

		// When: the guard fails
		if (ordering.isLe()) {
			unreachable("a Greater ordering should fail the isLe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("main isGe() narrows to Greater or Equal and to a main Ordering", async (t) => {
	await t.step(
		"the guarded ordering matches on the Greater or Equal arms alone and keeps its methods",
		() => {
			// Given: a main Ordering typed as any variant
			/** What the Equal arm returns, the arm the ordering takes. */
			const EQUAL_LABEL = "eq";

			/** What the Greater arm returns. */
			const GREATER_LABEL = "gt";

			const ordering: Ordering = Equal();

			// When: guarding it with isGe()
			if (ordering.isGe()) {
				// Then: only the Greater or Equal arms are required, and its methods still chain
				const value = coreMini.match(ordering)({
					Equal: () => EQUAL_LABEL,
					Greater: () => GREATER_LABEL,
				});

				assertEquals(
					value,
					EQUAL_LABEL,
					"the guarded Equal ordering should take its Equal arm",
				);
				const reversed: Ordering = ordering.reverse();

				assertEquals(
					reversed,
					Equal(),
					"the guarded Equal ordering should still reverse to Equal",
				);
			} else {
				unreachable("an Equal ordering should pass the isGe() guard");
			}
		},
	);

	await t.step("an unguarded ordering needs every arm", () => {
		// Given: a main Ordering typed as any variant
		/** What the Equal arm returns, the arm the ordering takes. */
		const EQUAL_LABEL = "eq";

		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Equal();

		// When: matching it with only the Greater or Equal arms
		// @ts-expect-error: the Less arm is missing
		const value = coreMini.match(ordering)({
			Equal: () => EQUAL_LABEL,
			Greater: () => GREATER_LABEL,
		});

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			EQUAL_LABEL,
			"the Equal ordering should still take its Equal arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: the guard fails
		if (ordering.isGe()) {
			unreachable("a Less ordering should fail the isGe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});
