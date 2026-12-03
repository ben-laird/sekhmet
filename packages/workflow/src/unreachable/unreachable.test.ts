/**
 * How `unreachable` marks code the types rule out: an exhaustive `switch`
 * that meets a value it cannot, the message and cause it panics with, its
 * guard, and the types that let it compile only where a value is `never`.
 */

import { Issue, readIssue } from "@sekhmet/issue/issue";
import type * as mini from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	isUnreachablePanic,
	type UnreachableCause,
	unreachable,
} from "@/src/unreachable/unreachable.ts";

/** Where a user who hits an unreachable path should file an issue. */
const ISSUE_URL = new URL("https://example.com/issues");

/** The first line of every `unreachable` panic's message. */
const UNREACHABLE_HEADER = "an unreachable code path was executed";

/** The shapes {@linkcode area} handles, and so the only ones the types allow. */
type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number };

/** An exhaustive switch over {@linkcode Shape}, ending in `unreachable`. */
function area(shape: Shape): number {
	switch (shape.kind) {
		case "circle": {
			return Math.PI * shape.r ** 2;
		}
		case "square": {
			return shape.side ** 2;
		}
		default: {
			return unreachable({
				value: shape,
				issueUrl: ISSUE_URL,
			});
		}
	}
}

/** A check that only `true` passes the types; anything else is impossible. */
function onlyTrue(flag: true): void {
	if (flag === true) {
		return;
	}
	unreachable({ value: flag });
}

Deno.test("unreachable records and renders the impossible value", () => {
	// Given: a shape from untyped input that the types rule out
	const triangle = JSON.parse('{ "kind": "triangle", "sides": [3, 4, 5] }');

	// When: the exhaustive switch meets it
	const thrown = assertThrows(
		() => area(triangle),
		Panic,
		undefined,
		"the switch should panic on a shape it has no case for",
	);

	// Then: the message shows the value and the issue URL; the cause keeps both
	assertEquals(
		thrown.name,
		"Panic (workflow/Unreachable)",
		"the panic should be named after unreachable",
	);

	assertEquals(
		thrown.message,
		[
			UNREACHABLE_HEADER,
			'Impossible value: { kind: "triangle", sides: [3, 4, 5] }',
			`Please file an issue at ${ISSUE_URL}`,
		].join("\n"),
		"the message should render the impossible value, then where to file an issue",
	);

	assert(
		isUnreachablePanic(thrown),
		"isUnreachablePanic should recognize unreachable's panic",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{ value: triangle, issueUrl: ISSUE_URL },
		"the cause should keep the impossible value and the issue URL",
	);
});

Deno.test("unreachable without options panics with the header alone", () => {
	// Given: no options

	// When: unreachable runs
	const thrown = assertThrows(
		() => unreachable(),
		Panic,
		undefined,
		"unreachable should panic",
	);

	// Then: no value line, no issue line, and no value in the cause
	assertEquals(
		thrown.message,
		UNREACHABLE_HEADER,
		"without options the message should be the header alone",
	);

	assert(
		isUnreachablePanic(thrown),
		"isUnreachablePanic should recognize unreachable's panic",
	);

	assertFalse(
		"value" in Issue.fromMini(thrown.cause).value(),
		"a cause given no value should have no value key",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{ issueUrl: undefined },
		"a cause given no options should hold only an undefined issue URL",
	);
});

Deno.test("unreachable tells a passed undefined from no value", () => {
	// Given: an impossible value that is undefined at runtime
	// Parsing hides the value from the types, which would rule it out
	const missing = JSON.parse("null") ?? undefined;

	// When: unreachable runs with it
	const thrown = assertThrows(
		() => onlyTrue(missing),
		Panic,
		undefined,
		"onlyTrue should panic on a value other than true",
	);

	// Then: the value line and the cause both record undefined
	assertEquals(
		thrown.message,
		`${UNREACHABLE_HEADER}\nImpossible value: undefined`,
		"a passed undefined should get a value line",
	);

	assert(
		isUnreachablePanic(thrown),
		"isUnreachablePanic should recognize unreachable's panic",
	);

	assert(
		"value" in Issue.fromMini(thrown.cause).value(),
		"a cause given an undefined value should still have a value key",
	);
});

Deno.test("unreachable never throws while rendering a hostile value", () => {
	// Given: a cyclic value holding a BigInt, a symbol, a function, a throwing
	// getter and a throwing toJSON
	const hostile: Record<string, unknown> = {
		big: 1n,
		tag: Symbol("t"),
		fn: area,
		get boom(): never {
			throw new Error("getter ran");
		},
		toJSON: (): never => {
			throw new Error("toJSON ran");
		},
	};
	hostile.self = hostile;
	const untyped = JSON.parse("null") ?? hostile;

	// When: unreachable runs with it
	const thrown = assertThrows(
		() => onlyTrue(untyped),
		Panic,
		undefined,
		"onlyTrue should panic, not rethrow what the value's code throws",
	);

	// Then: it panics with every part rendered, and no user code ran
	assertEquals(
		thrown.message,
		`${UNREACHABLE_HEADER}\nImpossible value: { big: 1n, tag: Symbol(t), fn: [Function: area], boom: [Getter], toJSON: [Function: toJSON], self: [Circular] }`,
		"every part should render without running the getter or toJSON",
	);
});

Deno.test("unreachable panics with a workflow/Unreachable issue as the cause", () => {
	// Given: untyped input that slipped past the types
	const triangle = JSON.parse('{ "kind": "triangle" }');

	// When: the exhaustive switch meets it
	const thrown = assertThrows(
		() => area(triangle),
		Panic,
		undefined,
		"area should panic on a triangle",
	);

	// Then: the cause is an issue with unreachable's code, the header as its
	// message and the cause record as its value; the panic is named after it
	const cause = readIssue(thrown.cause);

	assertEquals(
		[thrown.name, cause?.code(), cause?.message(), cause?.value()],
		[
			"Panic (workflow/Unreachable)",
			"workflow/Unreachable",
			UNREACHABLE_HEADER,
			{ value: { kind: "triangle" }, issueUrl: ISSUE_URL },
		],
		"the panic should be named after its issue's code, and the issue hold the header and the cause record",
	);
});

Deno.test("isUnreachablePanic accepts only an unreachable panic", () => {
	// Given: an unreachable panic
	const real = assertThrows(() => unreachable(), "unreachable should panic");

	// Given: a hand-built panic with the same name, whose cause is no issue
	const unissued = new Panic<UnreachableCause>({
		name: "Unreachable",
		message: "",
		cause: { issueUrl: undefined },
	});

	// When: the guard checks each
	const verdicts = [real, unissued, undefined].map(isUnreachablePanic);

	// Then: only the real one passes
	assertEquals(
		verdicts,
		[true, false, false],
		"the guard should accept the panic unreachable threw, and no panic without an issue cause",
	);
});

Deno.test("options cannot override unreachable's name", () => {
	// Given: options carrying a name, passed through a wider variable
	const options = { issueUrl: ISSUE_URL, name: "Evil" };

	// When: unreachable runs with them
	const thrown = assertThrows(
		() => unreachable(options),
		Panic,
		undefined,
		"unreachable should panic",
	);

	// Then: the name is unreachable's own
	assertEquals(
		thrown.name,
		"Panic (workflow/Unreachable)",
		"a name in the options should not rename the panic",
	);
});

Deno.test("a runtime's hook and catchUnwind see an unreachable panic", () => {
	// Given: a runtime whose hook counts unreachable panics
	const runtime = definePanicRuntime();
	let bugs = 0;
	runtime.setHook(({ payload }) => {
		if (isUnreachablePanic(payload)) {
			bugs++;
		}
	});

	// When: unreachable runs inside the boundary
	const result = runtime
		.catchUnwind(() => unreachable())
		.poll()
		.expectReady("the work is sync");
	// {}

	// Then: the hook reported it, and the boundary settled it as Panicked
	assertEquals(bugs, 1, "the hook should report the panic once");

	assert(
		result.isPanicked() && isUnreachablePanic(result.unwrapPanicked()),
		"the boundary should settle the unreachable panic as Panicked",
	);
});

Deno.test("unreachable and its guard have exact types", () => {
	// Given: a caught value
	const value: unknown = assertThrows(
		() => unreachable(),
		"unreachable should panic",
	);

	// When: the guard narrows it

	// Then: it is a Panic of UnreachableCause, and unreachable returns never
	if (isUnreachablePanic(value)) {
		assertType<IsExact<typeof value, Panic<mini.Issue<UnreachableCause>>>>(
			true,
		);
	}
	assertType<IsExact<ReturnType<typeof unreachable>, never>>(true);
	assertType<
		IsExact<
			UnreachableCause,
			{ readonly value?: unknown; readonly issueUrl: URL | undefined }
		>
	>(true);
});

Deno.test("unreachable compiles only for a value narrowed to never", () => {
	// Given: a value whose type is not narrowed, and calls that must not
	// compile, never run
	const notNarrowed: Shape = { kind: "circle", r: 1 };
	const neverRun = (): void => {
		// When: passing it, undefined, a name or a string URL

		// Then: each is a type error
		// @ts-expect-error a Shape is not never: the switch is not exhaustive
		unreachable({ value: notNarrowed });
		// @ts-expect-error undefined is not never either
		unreachable({ value: undefined });
		// @ts-expect-error options have no name: they cannot rename the panic
		unreachable({ name: "Evil" });
		// @ts-expect-error the issue URL is a URL, not a string
		unreachable({ issueUrl: "https://example.com" });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});

Deno.test("an unreachable panic widens to a Panic of unknown, never the reverse", () => {
	// Given: a narrowed unreachable panic
	const narrow = assertThrows(() => unreachable(), "unreachable should panic");

	assert(
		isUnreachablePanic(narrow),
		"unreachable's panic should narrow to an unreachable panic",
	);

	// Given: a Panic of unknown cause
	const wide = new Panic<unknown>({ message: "", cause: 1 });

	// When: assigning between them both ways
	// @ts-expect-error a Panic of unknown cause is not an unreachable panic
	const narrowed: Panic<mini.Issue<UnreachableCause>> = wide;
	const widened: Panic<unknown> = narrow;

	// Then: only widening compiles
	assertEquals(
		[narrowed, widened],
		[wide, narrow],
		"both assignments should still run as plain assignments",
	);
});
