/**
 * How `invariant` asserts what only a bug can break: it returns on a truthy
 * condition, panics around the expected behavior on a falsy one, is
 * recognized by `isInvariantPanic`, and narrows the condition it checked.
 */

import { Issue, readIssue } from "@sekhmet/issue/issue";
import type * as mini from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type InvariantCause,
	invariant,
	isInvariantPanic,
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

	// Then: the message reads as the "should" statement; the cause keeps all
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

	assert(isInvariantPanic(thrown), "isInvariantPanic should recognize it");

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{
			check: { kind: "condition", condition: 0 },
			expectedBehavior: EXPECTED,
			issueUrl: ISSUE_URL,
		},
		"the cause should keep the falsy condition, the expected behavior and the issue URL",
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
	// message and the cause record as its value; the panic is named after it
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
		"the panic should be named after its issue's code, and the issue hold the header and the cause record",
	);
});

Deno.test("isInvariantPanic accepts only an invariant panic", () => {
	// Given: an invariant panic
	const real = assertThrows(() => {
		invariant(false, { expectedBehavior: EXPECTED });
	}, "invariant should panic on false");

	// Given: a hand-built panic with the same name, whose cause is no issue
	const unissued = new Panic<InvariantCause>({
		name: "Invariant",
		message: "",
		cause: {
			check: { kind: "condition", condition: false },
			expectedBehavior: "",
			issueUrl: undefined,
		},
	});

	// When: the guard checks each
	const verdicts = [real, unissued, "Invariant"].map(isInvariantPanic);

	// Then: only the real one passes
	assertEquals(
		verdicts,
		[true, false, false],
		"the guard should accept the panic invariant threw, and no panic without an issue cause",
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
		if (isInvariantPanic(payload)) {
			broken.push(Issue.fromMini(payload.cause).value().expectedBehavior);
		}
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

	// Then: it is narrowed to string, and the guard narrows to the cause
	assertType<IsExact<typeof first, string>>(true);
	const value: unknown = first;
	if (isInvariantPanic(value)) {
		assertType<IsExact<typeof value, Panic<mini.Issue<InvariantCause>>>>(true);
	}

	assertEquals(first, ITEM, "the narrowed value should be the cart's item");
});

Deno.test("an invariant cause narrows on the check that failed", () => {
	// Given: a panic from a broken invariant
	const thrown = assertThrows(() => {
		invariant("", { expectedBehavior: EXPECTED });
	}, "invariant should panic on an empty string");

	assert(isInvariantPanic(thrown), "invariant should panic as an invariant");
	const { check } = Issue.fromMini(thrown.cause).value();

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

Deno.test("an invariant panic widens to a Panic of unknown, never the reverse", () => {
	// Given: a narrowed invariant panic
	const narrow = assertThrows(() => {
		invariant(false, { expectedBehavior: EXPECTED });
	}, "invariant should panic on false");

	assert(
		isInvariantPanic(narrow),
		"invariant's panic should narrow to an invariant panic",
	);

	// Given: a Panic of unknown cause
	const wide = new Panic<unknown>({ message: "", cause: 1 });

	// When: assigning between them both ways
	const widened: Panic<unknown> = narrow;
	// @ts-expect-error a Panic of unknown cause is not an invariant panic
	const narrowed: Panic<mini.Issue<InvariantCause>> = wide;

	// Then: only widening compiles
	assertEquals(
		[widened, narrowed],
		[narrow, wide],
		"both assignments should still run as plain assignments",
	);
});
