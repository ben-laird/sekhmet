/**
 * How `defined` checks that a value is present: what each absent mode lets
 * through and panics on, the invariant panic it throws, how it reads an
 * untyped caller's options, and how far it narrows the value's type.
 */

import { Issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { type DefinedValue, defined } from "@/src/invariant/defined.ts";
import { isInvariantPanic } from "@/src/invariant/invariant.ts";

/** The expected behavior every check in this file states. */
const EXPECTED = "every item in the cart should have a price";

Deno.test("defined returns present values, falsy ones included", () => {
	// Given: falsy and truthy values that are neither null nor undefined
	const values: unknown[] = [0, -0, "", false, Number.NaN, 0n, 1, "x", {}];

	// When: defined checks each, in every absent mode
	const checked = (["nullish", "undefined", "null"] as const).map((absent) => {
		return values.map((value) => {
			return defined(value, { absent, expectedBehavior: EXPECTED });
		});
	});

	// Then: each comes back as itself
	assertEquals(
		checked,
		[values, values, values],
		"every mode should return a present value as itself, however falsy",
	);
});

Deno.test("defined panics on what each absent mode counts as absent", async (t) => {
	await t.step("nullish, the default, rejects null and undefined", () => {
		// Given: null and undefined

		// When: defined checks each without an absent mode
		const thrown = [null, undefined].map((value) => {
			return assertThrows(
				() => {
					defined(value, { expectedBehavior: EXPECTED });
				},
				Panic,
				undefined,
				"defined should panic on a nullish value by default",
			);
		});

		// Then: both panic as invariants, keeping the value and the mode
		assertEquals(
			thrown.map((panic) => {
				return isInvariantPanic(panic)
					? Issue.fromMini(panic.cause).value().check
					: undefined;
			}),
			[
				{ kind: "defined", absent: "nullish", value: null },
				{ kind: "defined", absent: "nullish", value: undefined },
			],
			"each panic should be an invariant panic keeping the nullish mode and the value",
		);
	});

	await t.step("undefined rejects only undefined", () => {
		// Given: null and undefined, with only undefined absent
		const options = {
			absent: "undefined",
			expectedBehavior: EXPECTED,
		} as const;

		// When: defined checks each
		const kept = defined(null, options);
		const thrown = assertThrows(
			() => defined(undefined, options),
			Panic,
			undefined,
			"the undefined mode should panic on undefined",
		);

		// Then: null passes; undefined panics
		assertEquals(kept, null, "the undefined mode should let null through");

		assert(isInvariantPanic(thrown), "defined should panic as an invariant");

		assertEquals(
			Issue.fromMini(thrown.cause).value().check,
			{ kind: "defined", absent: "undefined", value: undefined },
			"the check should keep the undefined mode and the value",
		);
	});

	await t.step("null rejects only null", () => {
		// Given: null and undefined, with only null absent
		const options = { absent: "null", expectedBehavior: EXPECTED } as const;

		// When: defined checks each
		const kept = defined(undefined, options);
		const thrown = assertThrows(
			() => defined(null, options),
			Panic,
			undefined,
			"the null mode should panic on null",
		);

		// Then: undefined passes; null panics
		assertEquals(kept, undefined, "the null mode should let undefined through");

		assert(isInvariantPanic(thrown), "defined should panic as an invariant");

		assertEquals(
			Issue.fromMini(thrown.cause).value().check,
			{ kind: "defined", absent: "null", value: null },
			"the check should keep the null mode and the value",
		);
	});
});

Deno.test("defined's panic shows the absent value and the issue URL", () => {
	/** Where a user who hits the panic should file an issue. */
	const ISSUE_URL = new URL("https://example.com/issues");

	// Given: a missing price and an issue URL

	// When: defined checks it
	const thrown = assertThrows(
		() =>
			defined(undefined, { expectedBehavior: EXPECTED, issueUrl: ISSUE_URL }),
		Panic,
		undefined,
		"defined should panic on a missing price",
	);

	// Then: the message names the absent value; the cause keeps everything
	assertEquals(
		thrown.name,
		"Panic (workflow/Invariant)",
		"defined's panic should be named Invariant",
	);

	assertEquals(
		thrown.message,
		[
			"an invariant was violated",
			`Expected behavior: ${EXPECTED}`,
			"Absent value: undefined",
			`Please file an issue at ${ISSUE_URL}`,
		].join("\n"),
		"the message should state the expected behavior, the absent value, then where to file an issue",
	);

	assert(isInvariantPanic(thrown), "defined should panic as an invariant");

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{
			check: { kind: "defined", absent: "nullish", value: undefined },
			expectedBehavior: EXPECTED,
			issueUrl: ISSUE_URL,
		},
		"the cause should keep the check, the expected behavior and the issue URL",
	);
});

Deno.test("defined reads an untyped caller's options without throwing", () => {
	// Given: options that are null, carry an unknown mode, or throw on read
	const hostile = new Proxy(
		{},
		{
			has: (): never => {
				throw new Error("trap ran");
			},
		},
	);
	const untyped: unknown[] = [null, { absent: "falsy" }, hostile];

	// When: defined checks a null value with each
	const checks = untyped.map((options) => {
		const thrown = assertThrows(
			() => {
				Reflect.apply(defined, undefined, [null, options]);
			},
			Panic,
			undefined,
			"defined should panic on null, whatever its options",
		);
		return isInvariantPanic(thrown)
			? Issue.fromMini(thrown.cause).value()
			: undefined;
	});

	// Then: each panics as an invariant, treating absent as nullish
	assertEquals(
		checks.map((cause) => cause?.check),
		[
			{ kind: "defined", absent: "nullish", value: null },
			{ kind: "defined", absent: "nullish", value: null },
			{ kind: "defined", absent: "nullish", value: null },
		],
		"unreadable or unknown modes should fall back to nullish",
	);

	assertEquals(
		checks.map((cause) => cause?.expectedBehavior),
		["(not given)", "(not given)", "[unrenderable value]"],
		"a missing expected behavior should read as not given, and an unreadable one as unrenderable",
	);
});

Deno.test("defined narrows by its absent mode", () => {
	// Given: a value that may be null or undefined
	const maybe: number | null | undefined = [1, null, undefined][0];

	// When: defined checks it in each absent mode
	const nullish = defined(maybe, { expectedBehavior: EXPECTED });
	const explicit = defined(maybe, {
		absent: "nullish",
		expectedBehavior: EXPECTED,
	});
	const noUndefined = defined(maybe, {
		absent: "undefined",
		expectedBehavior: EXPECTED,
	});
	const noNull = defined(maybe, { absent: "null", expectedBehavior: EXPECTED });

	// Then: each removes exactly what it counts as absent
	assertType<IsExact<typeof nullish, number>>(true);
	assertType<IsExact<typeof explicit, number>>(true);
	assertType<IsExact<typeof noUndefined, number | null>>(true);
	assertType<IsExact<typeof noNull, number | undefined>>(true);
	assertType<IsExact<DefinedValue<string | null, "undefined">, string | null>>(
		true,
	);

	assertEquals(
		[nullish, explicit, noUndefined, noNull],
		[1, 1, 1, 1],
		"every mode should return the present value",
	);
});

Deno.test("defined with a mode only known as a union narrows to what every mode allows", () => {
	/** A present value. */
	const VALUE = "x";

	// Given: a check whose absent mode is typed as two modes
	const check = (
		value: string | null | undefined,
		absent: "undefined" | "null",
	) => {
		return defined(value, { absent, expectedBehavior: EXPECTED });
	};

	// When: defined checks a value with it
	const value = check(VALUE, "null");

	// Then: it is narrowed only as far as either mode would
	assertType<IsExact<typeof value, string | null | undefined>>(true);

	assertEquals(value, VALUE, "the present value should come back as itself");
});

Deno.test("defined rejects options it does not take", () => {
	// Given: calls that must not compile, never run
	const neverRun = (): void => {
		// When: leaving out the expected behavior, or giving an unknown mode

		// Then: each is a type error
		// @ts-expect-error the expected behavior is required
		defined(1, {});
		// @ts-expect-error "falsy" is not an absent mode: truthiness is never tested
		defined(1, { absent: "falsy", expectedBehavior: EXPECTED });
		// @ts-expect-error options have no name: they cannot rename the panic
		defined(1, { expectedBehavior: EXPECTED, name: "Evil" });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});

Deno.test("a defined value widens to its input, never the reverse", () => {
	/** The present value. */
	const VALUE = "a";

	// Given: a value narrowed by defined, and one that may be absent
	const maybe: string | undefined = [VALUE, undefined][0];
	const narrow = defined(maybe, { expectedBehavior: EXPECTED });

	// When: assigning between them both ways
	const widened: string | undefined = narrow;
	// @ts-expect-error a value that may be undefined is not narrowed
	const narrowed: typeof narrow = maybe;

	// Then: only widening compiles
	assertEquals(
		[widened, narrowed],
		[VALUE, VALUE],
		"both assignments should still run as plain assignments",
	);
});

Deno.test("a defined value rejects its input, then widens to it", () => {
	/** The present value. */
	const VALUE = "a";

	// Given: a value narrowed by defined, and one that may be absent
	const maybe: string | undefined = [VALUE, undefined][0];
	const narrow = defined(maybe, { expectedBehavior: EXPECTED });

	// When: assigning between them, rejection first
	// @ts-expect-error a value that may be undefined is not narrowed
	const narrowed: typeof narrow = maybe;
	const widened: typeof maybe = narrow;

	// Then: the order changes nothing: only widening compiles
	assertEquals(
		[narrowed, widened],
		[VALUE, VALUE],
		"both assignments should still run as plain assignments",
	);
});

Deno.test("defined with absent explicitly undefined narrows as nullish", () => {
	// Given: a value that may be null or undefined, and an undefined mode
	const maybe: number | null | undefined = [1, null, undefined][0];
	const thrown = assertThrows(
		() => {
			defined(null, { absent: undefined, expectedBehavior: EXPECTED });
		},
		Panic,
		undefined,
		"an undefined mode should panic on null, as nullish does",
	);

	// When: defined checks it with absent: undefined
	const value = defined(maybe, {
		absent: undefined,
		expectedBehavior: EXPECTED,
	});

	// Then: the type and the runtime both treat it as "nullish"
	assertType<IsExact<typeof value, number>>(true);

	assert(isInvariantPanic(thrown), "defined should panic as an invariant");

	assertEquals(
		Issue.fromMini(thrown.cause).value().check,
		{ kind: "defined", absent: "nullish", value: null },
		"the check should record the mode as nullish",
	);

	assertEquals(value, 1, "the present value should come back as itself");
});
