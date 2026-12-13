/**
 * How `invariant` asserts what only a bug can break: it returns on a truthy
 * condition, panics around the expected behavior on a falsy one, is
 * read by `invariantInfo`, and narrows the condition it checked.
 */

import type { Option } from "@sekhmet/enum/option";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type InvariantInfo,
	invariant,
	invariantInfo,
} from "@/src/invariant/invariant.ts";

/** The expected behavior every check in this file states. */
const EXPECTED = "the cart should never be empty at checkout";

Deno.test("invariant returns when the condition is truthy", () => {
	// Given: truthy conditions of several types
	const conditions: unknown[] = [true, 1, "x", {}, []];

	// When: invariant checks each
	const checked = conditions.map((condition) => {
		invariant(condition, { expectedBehavior: EXPECTED });
		return condition;
	});

	// Then: none panicked
	assertEquals(checked, conditions, "every truthy condition should pass");
});

Deno.test("invariant panics around the expected behavior", () => {
	/** Where a user who hits the panic should file an issue. */
	const ISSUE_URL = new URL("https://example.com/issues");

	// Given: a broken condition and an issue URL

	// When: invariant checks it
	const thrown = assertThrows(
		() => invariant(0, { expectedBehavior: EXPECTED, issueUrl: ISSUE_URL }),
		Panic,
		undefined,
		"invariant should panic on a falsy condition",
	);

	// Then: the message reads as the "should" statement; the info keeps all
	assertEquals(
		thrown.name,
		"Panic (workflow/Invariant)",
		"invariant's panic should be named Invariant",
	);

	assertEquals(
		thrown.message,
		[
			"an invariant was violated",
			`Expected behavior: ${EXPECTED}`,
			`Please file an issue at ${ISSUE_URL}`,
		].join("\n"),
		"the message should state the expected behavior, then where to file an issue",
	);

	assert(invariantInfo(thrown).isSome(), "invariantInfo should recognize it");

	assertEquals(
		invariantInfo(thrown).unwrap(),
		{
			check: { kind: "condition", condition: 0 },
			expectedBehavior: EXPECTED,
			issueUrl: ISSUE_URL,
		},
		"the info should keep the falsy condition, the expected behavior and the issue URL",
	);
});

Deno.test("invariant without an issue URL leaves its line out", () => {
	// Given: a broken condition and no issue URL

	// When: invariant checks it
	const thrown = assertThrows(
		() => invariant(null, { expectedBehavior: EXPECTED }),
		Panic,
		undefined,
		"invariant should panic on a falsy condition",
	);

	// Then: the message ends at the expected behavior
	assertEquals(
		thrown.message,
		`an invariant was violated\nExpected behavior: ${EXPECTED}`,
		"without an issue URL the message should end at the expected behavior",
	);
});

Deno.test("invariant panics with a workflow/Invariant issue as the cause", () => {
	// Given: a broken invariant
	const broken = (): void => {
		invariant(false, { expectedBehavior: EXPECTED });
	};

	// When: it panics
	const thrown = assertThrows(
		broken,
		Panic,
		undefined,
		"invariant should panic",
	);

	// Then: the cause is an issue with invariant's code, the header as its
	// message and the info as its value; the panic is named after it
	const cause = readIssue(thrown.cause);

	assertEquals(
		[thrown.name, cause?.code(), cause?.message(), cause?.value()],
		[
			"Panic (workflow/Invariant)",
			"workflow/Invariant",
			"an invariant was violated",
			{
				check: { kind: "condition", condition: false },
				expectedBehavior: EXPECTED,
				issueUrl: undefined,
			},
		],
		"the panic should be named after its issue's code, and the issue hold the header and the info",
	);
});

Deno.test("invariantInfo accepts only an invariant panic", () => {
	// Given: an invariant panic
	const real = assertThrows(() => {
		invariant(false, { expectedBehavior: EXPECTED });
	}, "invariant should panic on false");

	// Given: a hand-built panic with the same name, whose cause is no issue
	const unissued = new Panic<InvariantInfo>({
		name: "Invariant",
		message: "",
		cause: {
			check: { kind: "condition", condition: false },
			expectedBehavior: "",
			issueUrl: undefined,
		},
	});

	// When: reading the info of each
	const verdicts = [real, unissued, "Invariant"].map((value) => {
		return invariantInfo(value).isSome();
	});

	// Then: only the real one has it
	assertEquals(
		verdicts,
		[true, false, false],
		"invariantInfo should find the info of the panic invariant threw, and none in a panic without an issue cause",
	);
});

Deno.test("options cannot override invariant's name", () => {
	// Given: options carrying a name, passed through a wider variable
	const options = { expectedBehavior: EXPECTED, name: "Evil" };

	// When: invariant breaks with them
	const thrown = assertThrows(
		() => invariant(false, options),
		Panic,
		undefined,
		"invariant should panic on false",
	);

	// Then: the name is invariant's own
	assertEquals(
		thrown.name,
		"Panic (workflow/Invariant)",
		"a name in the options should not rename the panic",
	);
});

Deno.test("a runtime's hook and catchUnwind see an invariant panic", () => {
	// Given: a runtime whose hook records broken expectations
	const runtime = definePanicRuntime();
	const broken: string[] = [];
	runtime.setHook(({ payload }) => {
		invariantInfo(payload).inspect(({ expectedBehavior }) => {
			broken.push(expectedBehavior);
		});
	});

	// When: an invariant breaks inside the boundary
	runtime.catchUnwind(() => {
		invariant(false, { expectedBehavior: EXPECTED });
	});

	// Then: the hook saw the expected behavior
	assertEquals(
		broken,
		[EXPECTED],
		"the hook should see the broken expected behavior once",
	);
});

Deno.test("invariant narrows its condition", () => {
	/** The cart's only item. */
	const ITEM = "apple";

	// Given: a value that may be undefined
	const cart: readonly string[] = [ITEM];
	const first = cart[0];

	// When: invariant asserts it is defined
	invariant(first !== undefined, { expectedBehavior: EXPECTED });

	// Then: it is narrowed to string, and the info accessor hands out a main
	// Option of the info
	assertType<IsExact<typeof first, string>>(true);
	assertType<IsExact<ReturnType<typeof invariantInfo>, Option<InvariantInfo>>>(
		true,
	);

	assertEquals(first, ITEM, "the narrowed value should be the cart's item");
});

Deno.test("an invariant cause narrows on the check that failed", () => {
	// Given: a panic from a broken invariant
	const thrown = assertThrows(() => {
		invariant("", { expectedBehavior: EXPECTED });
	}, "invariant should panic on an empty string");

	const { check } = invariantInfo(thrown).expect(
		"invariant should panic as an invariant",
	);

	// When: narrowing on the check's kind
	assert(
		check.kind === "condition",
		"invariant's check should be a condition check",
	);

	// Then: the falsy condition is kept, typed unknown
	assertType<IsExact<typeof check.condition, unknown>>(true);

	assertEquals(
		check.condition,
		"",
		"the check should keep the falsy condition",
	);
});

Deno.test("invariant requires an expected behavior and nothing else", () => {
	// Given: calls that must not compile, never run
	const neverRun = (): void => {
		// When: leaving out the options, the expected behavior, or adding a name

		// Then: each is a type error
		// @ts-expect-error the options with the expected behavior are required
		invariant(true);
		// @ts-expect-error the expected behavior is required
		invariant(true, {});
		// @ts-expect-error options have no name: they cannot rename the panic
		invariant(true, { expectedBehavior: EXPECTED, name: "Evil" });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});
