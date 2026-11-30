import { assertEquals, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { match } from "@/src/core/mini/exit.ts";
import { Equal, Greater, Less, type Ordering } from "./core.ts";
import { isEq, isGe, isGt, isLe, isLt, isNe } from "./predicates.ts";

Deno.test("isLt returns true only for Less", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isLt on each

	// Then: only Less returns true
	assertEquals(isLt(less), true, "a Less ordering should read as less than");

	assertEquals(
		isLt(equal),
		false,
		"an Equal ordering should not read as less than",
	);

	assertEquals(
		isLt(greater),
		false,
		"a Greater ordering should not read as less than",
	);
});

Deno.test("isGt returns true only for Greater", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isGt on each

	// Then: only Greater returns true
	assertEquals(
		isGt(less),
		false,
		"a Less ordering should not read as greater than",
	);

	assertEquals(
		isGt(equal),
		false,
		"an Equal ordering should not read as greater than",
	);

	assertEquals(
		isGt(greater),
		true,
		"a Greater ordering should read as greater than",
	);
});

Deno.test("isEq returns true only for Equal", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isEq on each

	// Then: only Equal returns true
	assertEquals(isEq(less), false, "a Less ordering should not read as equal");

	assertEquals(isEq(equal), true, "an Equal ordering should read as equal");

	assertEquals(
		isEq(greater),
		false,
		"a Greater ordering should not read as equal",
	);
});

Deno.test("isNe returns true for Less and Greater, false for Equal", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isNe on each

	// Then: Less and Greater return true, Equal returns false
	assertEquals(isNe(less), true, "a Less ordering should read as not equal");

	assertEquals(
		isNe(equal),
		false,
		"an Equal ordering should not read as not equal",
	);

	assertEquals(
		isNe(greater),
		true,
		"a Greater ordering should read as not equal",
	);
});

Deno.test("isLe returns true for Less and Equal, false for Greater", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isLe on each

	// Then: Less and Equal return true, Greater returns false
	assertEquals(
		isLe(less),
		true,
		"a Less ordering should read as less than or equal",
	);

	assertEquals(
		isLe(equal),
		true,
		"an Equal ordering should read as less than or equal",
	);

	assertEquals(
		isLe(greater),
		false,
		"a Greater ordering should not read as less than or equal",
	);
});

Deno.test("isGe returns true for Greater and Equal, false for Less", () => {
	// Given: the three ordering states
	const less = Less();
	const equal = Equal();
	const greater = Greater();

	// When: checking isGe on each

	// Then: Greater and Equal return true, Less returns false
	assertEquals(
		isGe(less),
		false,
		"a Less ordering should not read as greater than or equal",
	);

	assertEquals(
		isGe(equal),
		true,
		"an Equal ordering should read as greater than or equal",
	);

	assertEquals(
		isGe(greater),
		true,
		"a Greater ordering should read as greater than or equal",
	);
});

Deno.test("isLt() narrows to Less and keeps the Ordering type", async (t) => {
	await t.step("a match after the guard needs only the Less arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Less arm returns. */
		const LESS_LABEL = "lt";

		const ordering: Ordering = Less();

		// When: guarding it with isLt()
		if (isLt(ordering)) {
			// Then: only the Less arm is required
			const value = match(ordering)({ Less: () => LESS_LABEL });

			assertEquals(
				value,
				LESS_LABEL,
				"the guarded Less ordering should take its Less arm",
			);
		} else {
			unreachable("a Less ordering should pass the isLt() guard");
		}
	});

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Less arm returns. */
		const LESS_LABEL = "lt";

		const ordering: Ordering = Less();

		// When: matching it with only the Less arm
		// @ts-expect-error: the Equal and Greater arms are missing
		const value = match(ordering)({ Less: () => LESS_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			LESS_LABEL,
			"the Less ordering should still take its Less arm at runtime",
		);
	});

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: guarding it with isLt()
		if (isLt(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Less(),
				"the guarded ordering should still be the Less it was",
			);
		} else {
			unreachable("a Less ordering should pass the isLt() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Greater();

		// When: the guard fails
		if (isLt(ordering)) {
			unreachable("a Greater ordering should fail the isLt() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("isEq() narrows to Equal and keeps the Ordering type", async (t) => {
	await t.step("a match after the guard needs only the Equal arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Equal arm returns. */
		const EQUAL_LABEL = "eq";

		const ordering: Ordering = Equal();

		// When: guarding it with isEq()
		if (isEq(ordering)) {
			// Then: only the Equal arm is required
			const value = match(ordering)({ Equal: () => EQUAL_LABEL });

			assertEquals(
				value,
				EQUAL_LABEL,
				"the guarded Equal ordering should take its Equal arm",
			);
		} else {
			unreachable("an Equal ordering should pass the isEq() guard");
		}
	});

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Equal arm returns. */
		const EQUAL_LABEL = "eq";

		const ordering: Ordering = Equal();

		// When: matching it with only the Equal arm
		// @ts-expect-error: the Less and Greater arms are missing
		const value = match(ordering)({ Equal: () => EQUAL_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			EQUAL_LABEL,
			"the Equal ordering should still take its Equal arm at runtime",
		);
	});

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: guarding it with isEq()
		if (isEq(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Equal(),
				"the guarded ordering should still be the Equal it was",
			);
		} else {
			unreachable("an Equal ordering should pass the isEq() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: the guard fails
		if (isEq(ordering)) {
			unreachable("a Less ordering should fail the isEq() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("isGt() narrows to Greater and keeps the Ordering type", async (t) => {
	await t.step("a match after the guard needs only the Greater arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Greater();

		// When: guarding it with isGt()
		if (isGt(ordering)) {
			// Then: only the Greater arm is required
			const value = match(ordering)({ Greater: () => GREATER_LABEL });

			assertEquals(
				value,
				GREATER_LABEL,
				"the guarded Greater ordering should take its Greater arm",
			);
		} else {
			unreachable("a Greater ordering should pass the isGt() guard");
		}
	});

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Greater();

		// When: matching it with only the Greater arm
		// @ts-expect-error: the Less and Equal arms are missing
		const value = match(ordering)({ Greater: () => GREATER_LABEL });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			GREATER_LABEL,
			"the Greater ordering should still take its Greater arm at runtime",
		);
	});

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Greater();

		// When: guarding it with isGt()
		if (isGt(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Greater(),
				"the guarded ordering should still be the Greater it was",
			);
		} else {
			unreachable("a Greater ordering should pass the isGt() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: the guard fails
		if (isGt(ordering)) {
			unreachable("an Equal ordering should fail the isGt() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("isNe() narrows to Less or Greater and keeps the Ordering type", async (t) => {
	await t.step(
		"a match after the guard needs only the Less or Greater arms",
		() => {
			// Given: an Ordering typed as any variant
			/** What the Less arm returns, the arm the ordering takes. */
			const LESS_LABEL = "lt";

			/** What the Greater arm returns. */
			const GREATER_LABEL = "gt";

			const ordering: Ordering = Less();

			// When: guarding it with isNe()
			if (isNe(ordering)) {
				// Then: only the Less or Greater arms are required
				const value = match(ordering)({
					Less: () => LESS_LABEL,
					Greater: () => GREATER_LABEL,
				});

				assertEquals(
					value,
					LESS_LABEL,
					"the guarded Less ordering should take its Less arm",
				);
			} else {
				unreachable("a Less ordering should pass the isNe() guard");
			}
		},
	);

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Less arm returns, the arm the ordering takes. */
		const LESS_LABEL = "lt";

		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Less();

		// When: matching it with only the Less or Greater arms
		// @ts-expect-error: the Equal arm is missing
		const value = match(ordering)({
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

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: guarding it with isNe()
		if (isNe(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Less(),
				"the guarded ordering should still be the Less it was",
			);
		} else {
			unreachable("a Less ordering should pass the isNe() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: the guard fails
		if (isNe(ordering)) {
			unreachable("an Equal ordering should fail the isNe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("isLe() narrows to Less or Equal and keeps the Ordering type", async (t) => {
	await t.step(
		"a match after the guard needs only the Less or Equal arms",
		() => {
			// Given: an Ordering typed as any variant
			/** What the Less arm returns. */
			const LESS_LABEL = "lt";

			/** What the Equal arm returns, the arm the ordering takes. */
			const EQUAL_LABEL = "eq";

			const ordering: Ordering = Equal();

			// When: guarding it with isLe()
			if (isLe(ordering)) {
				// Then: only the Less or Equal arms are required
				const value = match(ordering)({
					Less: () => LESS_LABEL,
					Equal: () => EQUAL_LABEL,
				});

				assertEquals(
					value,
					EQUAL_LABEL,
					"the guarded Equal ordering should take its Equal arm",
				);
			} else {
				unreachable("an Equal ordering should pass the isLe() guard");
			}
		},
	);

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Less arm returns. */
		const LESS_LABEL = "lt";

		/** What the Equal arm returns, the arm the ordering takes. */
		const EQUAL_LABEL = "eq";

		const ordering: Ordering = Equal();

		// When: matching it with only the Less or Equal arms
		// @ts-expect-error: the Greater arm is missing
		const value = match(ordering)({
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

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: guarding it with isLe()
		if (isLe(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Equal(),
				"the guarded ordering should still be the Equal it was",
			);
		} else {
			unreachable("an Equal ordering should pass the isLe() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Greater();

		// When: the guard fails
		if (isLe(ordering)) {
			unreachable("a Greater ordering should fail the isLe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});

Deno.test("isGe() narrows to Greater or Equal and keeps the Ordering type", async (t) => {
	await t.step(
		"a match after the guard needs only the Greater or Equal arms",
		() => {
			// Given: an Ordering typed as any variant
			/** What the Equal arm returns, the arm the ordering takes. */
			const EQUAL_LABEL = "eq";

			/** What the Greater arm returns. */
			const GREATER_LABEL = "gt";

			const ordering: Ordering = Equal();

			// When: guarding it with isGe()
			if (isGe(ordering)) {
				// Then: only the Greater or Equal arms are required
				const value = match(ordering)({
					Equal: () => EQUAL_LABEL,
					Greater: () => GREATER_LABEL,
				});

				assertEquals(
					value,
					EQUAL_LABEL,
					"the guarded Equal ordering should take its Equal arm",
				);
			} else {
				unreachable("an Equal ordering should pass the isGe() guard");
			}
		},
	);

	await t.step("an unguarded match needs every arm", () => {
		// Given: an Ordering typed as any variant
		/** What the Equal arm returns, the arm the ordering takes. */
		const EQUAL_LABEL = "eq";

		/** What the Greater arm returns. */
		const GREATER_LABEL = "gt";

		const ordering: Ordering = Equal();

		// When: matching it with only the Greater or Equal arms
		// @ts-expect-error: the Less arm is missing
		const value = match(ordering)({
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

	await t.step("the guarded value is still an Ordering", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Equal();

		// When: guarding it with isGe()
		if (isGe(ordering)) {
			// Then: it is still assignable to Ordering
			const same: Ordering = ordering;

			assertEquals(
				same,
				Equal(),
				"the guarded ordering should still be the Equal it was",
			);
		} else {
			unreachable("an Equal ordering should pass the isGe() guard");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: an Ordering typed as any variant
		const ordering: Ordering = Less();

		// When: the guard fails
		if (isGe(ordering)) {
			unreachable("a Less ordering should fail the isGe() guard");
		} else {
			// Then: the ordering keeps its declared type
			assertType<IsExact<typeof ordering, Ordering>>(true);
		}
	});
});
