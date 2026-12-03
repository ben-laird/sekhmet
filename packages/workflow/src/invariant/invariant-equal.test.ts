/**
 * How `invariantEqual` checks that two values are equal: by `Object.is` or
 * a custom `equals`, the invariant panic it throws with both values, how it
 * fails closed on options it cannot read, and the one type both values
 * share.
 */

import { Issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type InvariantCheck,
	isInvariantPanic,
} from "@/src/invariant/invariant.ts";
import {
	type InvariantEqualOptions,
	invariantEqual,
} from "@/src/invariant/invariant-equal.ts";

/** The expected behavior most checks in this file state. */
const EXPECTED = "a refund should never change the total paid";

Deno.test("invariantEqual returns when the values are equal by Object.is", () => {
	// Given: pairs Object.is calls equal, NaN and a shared object included
	const shared = { id: 1 };
	const pairs: [unknown, unknown][] = [
		[1, 1],
		["a", "a"],
		[Number.NaN, Number.NaN],
		[-0, -0],
		[shared, shared],
		[undefined, undefined],
	];

	// When: invariantEqual checks each
	const checked = pairs.map(([actual, expected]) => {
		invariantEqual({ actual, expected, expectedBehavior: EXPECTED });
		return actual;
	});

	// Then: none panicked
	assertEquals(
		checked.length,
		pairs.length,
		"every pair Object.is calls equal should pass",
	);
});

Deno.test("invariantEqual panics on values Object.is calls unequal", () => {
	// Given: pairs that == or deep equality would accept, but Object.is does not
	const pairs: [unknown, unknown][] = [
		[0, -0],
		[{ id: 1 }, { id: 1 }],
		[[1], [1]],
		[1, 2],
	];

	// When: invariantEqual checks each
	const thrown = pairs.map(([actual, expected]) => {
		return assertThrows(
			() => {
				invariantEqual({ actual, expected, expectedBehavior: EXPECTED });
			},
			Panic,
			undefined,
			"invariantEqual should panic on a pair Object.is calls unequal",
		);
	});

	// Then: each panics as an invariant, keeping both values
	assertEquals(
		thrown.map((panic) => {
			return isInvariantPanic(panic)
				? Issue.fromMini(panic.cause).value().check
				: undefined;
		}),
		pairs.map(([actual, expected]): InvariantCheck => {
			return { kind: "equal", actual, expected };
		}),
		"each panic should be an invariant panic keeping both values",
	);
});

Deno.test("invariantEqual's panic shows both values and the issue URL", () => {
	/** Where a user who hits the panic should file an issue. */
	const ISSUE_URL = new URL("https://example.com/issues");

	/** The total actually paid. */
	const ACTUAL = { total: 9 };

	/** The total that should have been paid. */
	const EXPECTED_TOTAL = { total: 10 };

	// Given: totals that differ, and an issue URL

	// When: invariantEqual checks them
	const thrown = assertThrows(
		() => {
			invariantEqual({
				actual: ACTUAL,
				expected: EXPECTED_TOTAL,
				expectedBehavior: EXPECTED,
				issueUrl: ISSUE_URL,
			});
		},
		Panic,
		undefined,
		"invariantEqual should panic on totals that differ",
	);

	// Then: the message renders both; the cause keeps everything
	assertEquals(
		thrown.name,
		"Panic (workflow/Invariant)",
		"invariantEqual's panic should be named Invariant",
	);

	assertEquals(
		thrown.message,
		[
			"an invariant was violated",
			`Expected behavior: ${EXPECTED}`,
			"Actual value: { total: 9 }",
			"Expected value: { total: 10 }",
			`Please file an issue at ${ISSUE_URL}`,
		].join("\n"),
		"the message should state the expected behavior, both values, then where to file an issue",
	);

	assert(
		isInvariantPanic(thrown),
		"invariantEqual should panic as an invariant",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{
			check: { kind: "equal", actual: ACTUAL, expected: EXPECTED_TOTAL },
			expectedBehavior: EXPECTED,
			issueUrl: ISSUE_URL,
		},
		"the cause should keep the check, the expected behavior and the issue URL",
	);
});

Deno.test("invariantEqual renders hostile and huge values without throwing", () => {
	/** The huge string's length. */
	const LENGTH = 5_000;

	/** How many characters of a string value the message keeps. */
	const KEPT = 200;

	// Given: a cyclic value and a huge string
	const cycle: { self?: unknown } = {};
	cycle.self = cycle;
	const huge = "a".repeat(LENGTH);

	// When: invariantEqual compares them
	const thrown = assertThrows(
		() => {
			invariantEqual<unknown>({
				actual: cycle,
				expected: huge,
				expectedBehavior: EXPECTED,
			});
		},
		Panic,
		undefined,
		"invariantEqual should panic on unequal values",
	);

	// Then: both render, bounded
	assertEquals(
		thrown.message.split("\n").slice(2),
		[
			"Actual value: { self: [Circular] }",
			`Expected value: "${"a".repeat(KEPT)}"… ${LENGTH - KEPT} more chars`,
		],
		"a cycle should render as circular, and a huge string cut with a count",
	);
});

Deno.test("invariantEqual compares with a custom equals", () => {
	/** The ID both users share. */
	const ID = 1;

	// Given: a comparator by ID, called as a method of the options
	const options = (
		actual: { id: number; name: string },
		expected: { id: number; name: string },
	): InvariantEqualOptions<{ id: number; name: string }> => {
		return {
			actual,
			expected,
			equals: ({ actual, expected }) => actual.id === expected.id,
			expectedBehavior: "a renamed user should keep their ID",
		};
	};

	// When: comparing objects with one ID and with two
	invariantEqual(options({ id: ID, name: "a" }, { id: ID, name: "b" }));
	const thrown = assertThrows(
		() => {
			invariantEqual(options({ id: ID, name: "a" }, { id: 2, name: "a" }));
		},
		Panic,
		undefined,
		"invariantEqual should panic on users with different IDs",
	);

	// Then: only the different IDs panic
	assert(
		isInvariantPanic(thrown),
		"invariantEqual should panic as an invariant",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value().check,
		{
			kind: "equal",
			actual: { id: ID, name: "a" },
			expected: { id: 2, name: "a" },
		},
		"the check should keep both users",
	);
});

Deno.test("invariantEqual treats an equals that is not a function as unequal", () => {
	/** A value equal to itself by Object.is. */
	const VALUE = 1;

	// Given: untyped options whose equals is not a function
	const options: unknown = {
		actual: VALUE,
		expected: VALUE,
		equals: "yes",
		expectedBehavior: EXPECTED,
	};

	// When: invariantEqual checks them
	const thrown = assertThrows(
		() => {
			Reflect.apply(invariantEqual, undefined, [options]);
		},
		Panic,
		undefined,
		"an equals that is not a function should make invariantEqual panic",
	);

	// Then: it panics as an invariant, keeping both values
	assert(
		isInvariantPanic(thrown),
		"invariantEqual should panic as an invariant",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value().check,
		{ kind: "equal", actual: VALUE, expected: VALUE },
		"the check should keep both values",
	);
});

Deno.test("invariantEqual with an explicitly undefined equals uses Object.is", () => {
	// Given: untyped options whose equals is undefined
	const options: unknown = {
		actual: Number.NaN,
		expected: Number.NaN,
		equals: undefined,
		expectedBehavior: EXPECTED,
	};

	// When: invariantEqual checks them
	const returned: unknown = Reflect.apply(invariantEqual, undefined, [options]);

	// Then: NaN equals NaN, so it returns
	assertEquals(
		returned,
		undefined,
		"NaN should equal NaN by Object.is, so invariantEqual should return",
	);
});

Deno.test("invariantEqual requires values of one type", () => {
	// Given: calls that must not compile, never run, and a comparator of strings
	const ones = { actual: 1, expected: 1, expectedBehavior: EXPECTED };
	const onStrings = (values: { actual: string; expected: string }): boolean => {
		return values.actual === values.expected;
	};
	const neverRun = (): void => {
		// When: comparing different types, or leaving out what is required

		// Then: each is a type error
		// @ts-expect-error a number never equals a string
		invariantEqual({ actual: 1, expected: "1", expectedBehavior: EXPECTED });
		// @ts-expect-error the expected behavior is required
		invariantEqual({ actual: 1, expected: 1 });
		// @ts-expect-error the expected value is required
		invariantEqual({ actual: 1, expectedBehavior: EXPECTED });
		// @ts-expect-error equals compares two values of the shared type
		invariantEqual({ ...ones, equals: onStrings });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});

Deno.test("invariantEqual fails closed on options it cannot read", async (t) => {
	await t.step("missing or non-object options panic", () => {
		// Given: options that are absent, null, or lack both values
		const untyped: unknown[][] = [[], [null], [{ expectedBehavior: EXPECTED }]];

		// When: invariantEqual is called with each
		const checks = untyped.map((args) => {
			const thrown = assertThrows(
				() => {
					Reflect.apply(invariantEqual, undefined, args);
				},
				Panic,
				undefined,
				"invariantEqual should panic on options it cannot read",
			);
			return isInvariantPanic(thrown)
				? Issue.fromMini(thrown.cause).value().check
				: undefined;
		});

		// Then: each panics as unequal, claiming no value it was not given
		const missing: InvariantCheck = { kind: "equal" };

		assertEquals(
			checks,
			[missing, missing, missing],
			"each check should claim no value it was not given",
		);
	});

	await t.step(
		"a value whose getter throws panics, marked unrenderable",
		() => {
			// Given: options whose actual and expected getters throw
			const options = {
				get actual(): never {
					throw new Error("getter ran");
				},
				get expected(): never {
					throw new Error("getter ran");
				},
				expectedBehavior: EXPECTED,
			};

			// When: invariantEqual checks them
			const thrown = assertThrows(
				() => invariantEqual(options),
				Panic,
				undefined,
				"invariantEqual should panic, not rethrow what a getter threw",
			);

			// Then: it panics; the message marks both values, the cause omits them
			assertEquals(
				thrown.message.split("\n").slice(2),
				[
					"Actual value: [unrenderable value]",
					"Expected value: [unrenderable value]",
				],
				"the message should mark both unreadable values as unrenderable",
			);

			assert(
				isInvariantPanic(thrown),
				"invariantEqual should panic as an invariant",
			);

			assertEquals(
				Issue.fromMini(thrown.cause).value().check,
				{ kind: "equal" },
				"the check should hold neither unreadable value",
			);

			assertEquals(
				"actual" in Issue.fromMini(thrown.cause).value().check,
				false,
				"the check should have no actual key at all",
			);
		},
	);

	await t.step("a Proxy whose every trap throws panics", () => {
		// Given: options that throw on any inspection
		const trap = (): never => {
			throw new Error("trap ran");
		};
		const hostile = new Proxy({}, { has: trap, get: trap });

		// When: invariantEqual checks them
		const thrown = assertThrows(
			() => {
				Reflect.apply(invariantEqual, undefined, [hostile]);
			},
			Panic,
			undefined,
			"invariantEqual should panic, not rethrow what a trap threw",
		);

		// Then: it panics as an invariant with nothing claimed
		assert(
			isInvariantPanic(thrown),
			"invariantEqual should panic as an invariant",
		);

		assertEquals(
			Issue.fromMini(thrown.cause).value().check,
			{ kind: "equal" },
			"the check should claim no value",
		);

		assertEquals(
			Issue.fromMini(thrown.cause).value().expectedBehavior,
			"[unrenderable value]",
			"an unreadable expected behavior should be marked unrenderable",
		);
	});

	await t.step("one readable value is kept, the other is not", () => {
		/** The readable actual value. */
		const ACTUAL = 1;

		// Given: options with a readable actual and a throwing expected
		const options = {
			actual: ACTUAL,
			get expected(): number {
				throw new Error("getter ran");
			},
			expectedBehavior: EXPECTED,
		};

		// When: invariantEqual checks them
		const thrown = assertThrows(
			() => invariantEqual(options),
			Panic,
			undefined,
			"invariantEqual should panic when it cannot read the expected value",
		);

		// Then: only the readable value is in the cause
		assert(
			isInvariantPanic(thrown),
			"invariantEqual should panic as an invariant",
		);

		assertEquals(
			Issue.fromMini(thrown.cause).value().check,
			{ kind: "equal", actual: ACTUAL },
			"the check should keep the readable value alone",
		);
	});
});

Deno.test("invariantEqual lets a throwing equals' error propagate unchanged", () => {
	// Given: a comparator that throws
	const boom = new Error("equals ran");
	const equals = (): boolean => {
		throw boom;
	};

	// When: invariantEqual compares with it
	const thrown = assertThrows(() => {
		invariantEqual({
			actual: 1,
			expected: 1,
			equals,
			expectedBehavior: EXPECTED,
		});
	}, "a throwing equals should make invariantEqual throw");

	// Then: the comparator's own error arrives, not a panic
	assertStrictEquals(
		thrown,
		boom,
		"the comparator's own error should arrive unchanged",
	);

	assertEquals(
		isInvariantPanic(thrown),
		false,
		"a comparator's error should not become an invariant panic",
	);
});

Deno.test("invariantEqual infers one type from both values", () => {
	// Given: pairs of literals, of a union and a literal, and of a number and null
	const statuses: ("open" | "closed")[] = ["open"];
	const status = statuses[0] ?? "closed";

	// When: invariantEqual checks each, observing T through equals
	invariantEqual({
		actual: 1,
		expected: 1,
		equals: (values) => {
			assertType<IsExact<typeof values.actual, number>>(true);
			return Object.is(values.actual, values.expected);
		},
		expectedBehavior: EXPECTED,
	});
	invariantEqual({
		actual: status,
		expected: "open",
		equals: (values) => {
			assertType<IsExact<typeof values.expected, string>>(true);
			return values.actual === values.expected;
		},
		expectedBehavior: EXPECTED,
	});
	const nullable = assertThrows(() => {
		invariantEqual({
			actual: 1,
			expected: null,
			equals: (values) => {
				assertType<IsExact<typeof values.actual, number | null>>(true);
				return values.actual === values.expected;
			},
			expectedBehavior: EXPECTED,
		});
	}, "1 should not equal null");

	// Then: T is the values' common type with literals widened (string, not
	// "open" | "closed"), and a type and null widen to a union
	assert(
		isInvariantPanic(nullable),
		"1 and null should be unequal, an invariant panic",
	);
});

Deno.test("invariantEqual's options are invariant in their type", () => {
	// Given: options over a literal type and over string
	const narrow: InvariantEqualOptions<"a"> = {
		actual: "a",
		expected: "a",
		expectedBehavior: EXPECTED,
	};
	const wide: InvariantEqualOptions<string> = {
		actual: "b",
		expected: "b",
		equals: ({ actual, expected }) => actual.length === expected.length,
		expectedBehavior: EXPECTED,
	};

	// When: assigning between them both ways, in both orders
	// @ts-expect-error a string comparator does not take "a" values' place
	const narrowed: InvariantEqualOptions<"a"> = wide;
	// @ts-expect-error equals of "a" values cannot compare any string
	const widened: InvariantEqualOptions<string> = narrow;
	// @ts-expect-error equals of "a" values cannot compare any string
	const widenedAgain: InvariantEqualOptions<string> = narrow;
	// @ts-expect-error a string comparator does not take "a" values' place
	const narrowedAgain: InvariantEqualOptions<"a"> = wide;

	// Then: neither direction compiles, since equals reads T and actual holds it
	assertEquals(
		[narrowed, widened, widenedAgain, narrowedAgain],
		[wide, narrow, narrow, wide],
		"the rejected assignments should still run as plain assignments",
	);
});
