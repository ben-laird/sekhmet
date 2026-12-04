/**
 * How a workflow panic is recognized: each `is…Panic` guard accepts a `Panic`
 * whose cause is an issue with its helper's code, from this copy of the
 * packages or another, and never throws, however hostile the value; and how
 * a message is assembled from lines.
 */

import { issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { invariant, isInvariantPanic } from "@/src/invariant/invariant.ts";
import {
	isTodoPanic,
	isUnimplementedPanic,
	todo,
	unimplemented,
} from "@/src/todo/todo.ts";
import {
	isUnreachablePanic,
	unreachable,
} from "@/src/unreachable/unreachable.ts";
import {
	issueLine,
	messageLines,
} from "@/src/workflow-panic/workflow-panic.ts";

/** Every guard, in the order the verdicts list them. */
const GUARDS: readonly ((value: unknown) => boolean)[] = [
	isTodoPanic,
	isUnimplementedPanic,
	isUnreachablePanic,
	isInvariantPanic,
];

/** The key every copy of primordials stores a struct's params under. */
const STRUCT_KEY = Symbol.for("@sekhmet/struct@1");

/** A getter or trap that throws, as caller code might. */
const boom = (): never => {
	throw new Error("caller code ran");
};

/** What each guard says about `value`, in {@linkcode GUARDS}' order. */
function verdictsOf(value: unknown): readonly boolean[] {
	return GUARDS.map((guard) => guard(value));
}

/** A `Panic` whose cause is `cause`. */
function panicWith(cause: unknown): Panic<unknown> {
	return new Panic({ message: "", cause });
}

Deno.test("each guard accepts its own helper's panic and no other kind's", () => {
	// Given: one panic from each helper
	const panics = [
		assertThrows(() => todo(), "todo should panic"),
		assertThrows(() => unimplemented(), "unimplemented should panic"),
		assertThrows(() => unreachable(), "unreachable should panic"),
		assertThrows(() => {
			invariant(false, { expectedBehavior: "it should hold" });
		}, "invariant should panic"),
	];

	// When: asking every guard about every panic
	const verdicts = panics.map(verdictsOf);

	// Then: only the diagonal holds
	assertEquals(
		verdicts,
		[
			[true, false, false, false],
			[false, true, false, false],
			[false, false, true, false],
			[false, false, false, true],
		],
		"each guard should accept its own helper's panic and reject the others'",
	);
});

Deno.test("a guard accepts a panic whose cause is another copy's issue", () => {
	// Given: a Panic whose cause has an issue's shape under the shared struct
	// key, as an issue built by a second copy of @sekhmet/issue does
	const otherCopys = panicWith({
		[STRUCT_KEY]: {
			code: "workflow/Todo",
			message: "a code path that is not implemented yet was executed",
			value: { description: undefined, subtasks: [], trackingUrl: undefined },
		},
	});

	// When: asking every guard about it
	const verdicts = verdictsOf(otherCopys);

	// Then: the todo guard accepts it
	assertEquals(
		verdicts,
		[true, false, false, false],
		"isTodoPanic should accept a panic whose cause is another copy's workflow/Todo issue",
	);
});

Deno.test("a guard accepts a hand-built panic with its code and info", () => {
	// Given: a Panic built by hand, whose cause is an issue with invariant's
	// code and an info record's keys
	const handBuilt = panicWith(
		issue({
			code: "workflow/Invariant",
			message: "not ours",
			value: {
				check: { kind: "condition", condition: false },
				expectedBehavior: "it should hold",
				issueUrl: undefined,
			},
		}),
	);

	// When: asking every guard about it
	const verdicts = verdictsOf(handBuilt);

	// Then: the invariant guard accepts it, since code and keys are all it reads
	assertEquals(
		verdicts,
		[false, false, false, true],
		"isInvariantPanic should accept any Panic whose cause issue has its code and an info's keys",
	);
});

Deno.test("a guard rejects a panic with its code whose value isn't its info", () => {
	/** The code `isTodoPanic` looks for. */
	const TODO_CODE = "workflow/Todo";

	// Given: panics whose cause is a workflow/Todo issue, but whose value is
	// null, a string, a record missing a key, or a Proxy whose `has` throws
	const withValue = (value: unknown): Panic<unknown> => {
		return panicWith(issue({ code: TODO_CODE, message: "", value }));
	};
	const values = [
		withValue(null),
		withValue("retry on timeout"),
		withValue({ description: undefined, subtasks: [] }),
		withValue(new Proxy({}, { has: boom })),
	];

	// When: asking isTodoPanic about each
	const verdicts = values.map(isTodoPanic);

	// Then: it rejects every one, so a caller never reads a field that isn't there
	assertEquals(
		verdicts,
		[false, false, false, false],
		"isTodoPanic should reject a workflow/Todo panic whose value lacks TodoInfo's keys",
	);
});

Deno.test("a guard rejects a panic whose info has a field of the wrong type", () => {
	/** Where a hand-built info says to file an issue. */
	const ISSUE_URL = new URL("https://example.com/issues");

	/** A well-formed TodoInfo, which each case below breaks in one field. */
	const TODO_INFO = {
		description: undefined,
		subtasks: [],
		trackingUrl: undefined,
	};

	/** A well-formed InvariantInfo, which each case below breaks in one field. */
	const INVARIANT_INFO = {
		check: { kind: "condition", condition: false },
		expectedBehavior: "it should hold",
		issueUrl: ISSUE_URL,
	};

	// Given: a panic with each guard's code whose info has every key, but one
	// field of the wrong type
	const withInfo = ({
		code,
		value,
	}: {
		code: string;
		value: unknown;
	}): Panic<unknown> => {
		return panicWith(issue({ code, message: "", value }));
	};
	const cases: [string, Panic<unknown>, (value: unknown) => boolean][] = [
		[
			"subtasks: null",
			withInfo({
				code: "workflow/Todo",
				value: { ...TODO_INFO, subtasks: null },
			}),
			isTodoPanic,
		],
		[
			"a subtask without a string description",
			withInfo({
				code: "workflow/Todo",
				value: { ...TODO_INFO, subtasks: [{ description: 1 }] },
			}),
			isTodoPanic,
		],
		[
			"description: 1",
			withInfo({
				code: "workflow/Unimplemented",
				value: { ...TODO_INFO, description: 1 },
			}),
			isUnimplementedPanic,
		],
		[
			"a string trackingUrl",
			withInfo({
				code: "workflow/Todo",
				value: { ...TODO_INFO, trackingUrl: ISSUE_URL.href },
			}),
			isTodoPanic,
		],
		[
			"a string issueUrl",
			withInfo({
				code: "workflow/Unreachable",
				value: { issueUrl: ISSUE_URL.href },
			}),
			isUnreachablePanic,
		],
		[
			"check: null",
			withInfo({
				code: "workflow/Invariant",
				value: { ...INVARIANT_INFO, check: null },
			}),
			isInvariantPanic,
		],
		[
			"a check of an unknown kind",
			withInfo({
				code: "workflow/Invariant",
				value: { ...INVARIANT_INFO, check: { kind: "vibes" } },
			}),
			isInvariantPanic,
		],
		[
			"a defined check with an unknown absent mode",
			withInfo({
				code: "workflow/Invariant",
				value: {
					...INVARIANT_INFO,
					check: { kind: "defined", absent: "falsy", value: null },
				},
			}),
			isInvariantPanic,
		],
		[
			"expectedBehavior: undefined",
			withInfo({
				code: "workflow/Invariant",
				value: { ...INVARIANT_INFO, expectedBehavior: undefined },
			}),
			isInvariantPanic,
		],
	];

	// When: asking each case's guard about its panic
	const verdicts = cases.map(([label, panic, guard]) => [label, guard(panic)]);

	// Then: every guard rejects its case, so its narrowing stays honest
	assertEquals(
		verdicts,
		cases.map(([label]) => [label, false]),
		"each guard should reject an info with a field of the wrong type",
	);
});

Deno.test("the guards reject what is no workflow panic, and never throw", () => {
	/** The code `isTodoPanic` looks for. */
	const TODO_CODE = "workflow/Todo";

	// Given: values that are no workflow panic, some of them hostile: an issue
	// that isn't in a panic, a panic of another code, causes whose reads throw,
	// a panic whose cause getter throws, and a Proxy around a todo panic whose
	// every trap throws
	const trap = { has: boom, get: boom, getPrototypeOf: boom, ownKeys: boom };
	class ThrowingCause extends Panic<unknown> {
		override get cause(): never {
			return boom();
		}
	}
	const values: unknown[] = [
		undefined,
		TODO_CODE,
		issue({ code: TODO_CODE, message: "", value: null }),
		panicWith(issue({ code: "config/NotFound", message: "", value: null })),
		panicWith({ code: TODO_CODE, message: "", value: null }),
		new ThrowingCause({ message: "", cause: null }),
		panicWith(new Proxy({}, trap)),
		panicWith({
			get [STRUCT_KEY](): never {
				return boom();
			},
		}),
		panicWith({ [STRUCT_KEY]: new Proxy({}, trap) }),
		new Proxy(
			assertThrows(() => todo(), Panic, undefined, "todo should panic"),
			trap,
		),
	];

	// When: asking every guard about every value
	const verdicts = values.map(verdictsOf);

	// Then: every guard rejects every one, and none threw
	assertEquals(
		verdicts,
		values.map(() => [false, false, false, false]),
		"every guard should reject each value without throwing",
	);
});

Deno.test("messageLines leaves out absent lines", () => {
	// Given: lines with gaps
	const lines = ["header", undefined, "body", undefined];

	// When: joining them
	const message = messageLines(lines);

	// Then: only the present lines remain
	assertEquals(
		message,
		"header\nbody",
		"only the present lines should remain, joined by newlines",
	);
});

Deno.test("issueLine names the issue URL, if there is one", () => {
	/** Where a user who hits the panic should file an issue. */
	const ISSUE_URL = "https://example.com/issues";

	// Given: an issue URL, and none
	const url = new URL(ISSUE_URL);

	// When: rendering each
	const lines = [issueLine(url), issueLine(undefined)];

	// Then: a URL makes a line; no URL makes none
	assertEquals(
		lines,
		[`Please file an issue at ${ISSUE_URL}`, undefined],
		"a URL should make a line, and no URL none",
	);
});
