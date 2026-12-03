/**
 * How `todo` and `unimplemented` mark code that does not exist: the message
 * each panics with, the cause it keeps, the guards that recognize it, and
 * the types that keep a caller from renaming or misdescribing it.
 */

import { Issue, readIssue } from "@sekhmet/issue/issue";
import type * as mini from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	isTodoPanic,
	isUnimplementedPanic,
	type Subtask,
	type TodoCause,
	type TodoOptions,
	todo,
	type UnimplementedCause,
	unimplemented,
} from "@/src/todo/todo.ts";

/** Where the unfinished work is tracked. */
const TRACKING_URL = new URL("https://example.com/issues/1");

/** The first line of every `todo` panic's message. */
const TODO_HEADER = "a code path that is not implemented yet was executed";

Deno.test("todo renders a header, the description and the checklist", () => {
	// Given: every option
	const options: TodoOptions = {
		description: "parse the config file",
		subtasks: [
			{ description: "read the file", complete: true },
			{ description: "validate it" },
			{ description: "cache it", complete: false },
		],
		trackingUrl: TRACKING_URL,
	};

	// When: todo runs
	const thrown = assertThrows(
		() => todo(options),
		Panic,
		undefined,
		"todo should panic",
	);

	// Then: the message has a line per part, in order
	assertEquals(
		thrown.message,
		[
			TODO_HEADER,
			`Todo: parse the config file (tracked at ${TRACKING_URL})`,
			"  - [x] read the file",
			"  - [ ] validate it",
			"  - [ ] cache it",
		].join("\n"),
		"the message should list the header, the tracked description, then a checkbox per subtask",
	);

	assertEquals(
		thrown.name,
		"Panic (workflow/Todo)",
		"a todo panic should be named after todo",
	);
});

Deno.test("todo leaves absent parts out of the message", async (t) => {
	await t.step("with no options, only the header", () => {
		// Given: no options

		// When: todo runs
		const thrown = assertThrows(
			() => todo(),
			Panic,
			undefined,
			"todo should panic",
		);

		// Then: the message is the header alone
		assertEquals(
			thrown.message,
			TODO_HEADER,
			"a todo with no options should panic with the header alone",
		);
	});

	await t.step("with a description only, no tracking suffix", () => {
		/** The description, given without a tracking URL. */
		const DESCRIPTION = "retry";

		// Given: a description without a URL

		// When: todo runs
		const thrown = assertThrows(
			() => todo({ description: DESCRIPTION }),
			Panic,
			undefined,
			"todo should panic",
		);

		// Then: the description line has no "(tracked at …)"
		assertEquals(
			thrown.message,
			`${TODO_HEADER}\nTodo: ${DESCRIPTION}`,
			"an untracked description should have no tracking suffix",
		);
	});

	await t.step("with a URL only, a tracking line", () => {
		// Given: a URL without a description

		// When: todo runs
		const thrown = assertThrows(
			() => todo({ trackingUrl: TRACKING_URL }),
			Panic,
			undefined,
			"todo should panic",
		);

		// Then: the URL gets a line of its own
		assertEquals(
			thrown.message,
			`${TODO_HEADER}\nTracked at ${TRACKING_URL}`,
			"a tracking URL without a description should get a line of its own",
		);
	});

	await t.step("with subtasks only, the checklist under the header", () => {
		// Given: a checklist alone

		// When: todo runs
		const thrown = assertThrows(
			() => todo({ subtasks: [{ description: "a", complete: true }] }),
			Panic,
			undefined,
			"todo should panic",
		);

		// Then: no description line sits between them
		assertEquals(
			thrown.message,
			`${TODO_HEADER}\n  - [x] a`,
			"a checklist without a description should sit right under the header",
		);
	});
});

Deno.test("todo's cause holds its options, with absent parts filled in", () => {
	/** The description of the todo given options. */
	const DESCRIPTION = "d";

	/** The one subtask's description. */
	const SUBTASK = "a";

	// Given: a description and subtasks, and no options at all
	const subtasks: readonly Subtask[] = [{ description: SUBTASK }];

	// When: todo runs with each
	const full = assertThrows(
		() => todo({ description: DESCRIPTION, subtasks }),
		"todo with options should panic",
	);
	const empty = assertThrows(() => todo(), "todo without options should panic");

	// Then: the causes are plain objects, undefined and [] where absent, and
	// each subtask is copied with `complete` spelled out
	assert(isTodoPanic(full) && isTodoPanic(empty), "both should be todo panics");

	assertEquals(
		Issue.fromMini(full.cause).value(),
		{
			description: DESCRIPTION,
			subtasks: [{ description: SUBTASK, complete: false }],
			trackingUrl: undefined,
		},
		"the cause should hold the options, with an unset complete spelled out as false",
	);

	assertEquals(
		Issue.fromMini(empty.cause).value(),
		{
			description: undefined,
			subtasks: [],
			trackingUrl: undefined,
		},
		"a cause without options should hold undefined and [] for each absent part",
	);
});

Deno.test("unimplemented is todo's layout under its own name and header", () => {
	/** The description of the deliberately missing path. */
	const DESCRIPTION = "writing to a read-only store";

	// Given: a description, a URL and a subtask
	const options: TodoOptions = {
		description: DESCRIPTION,
		subtasks: [{ description: "decide on a policy" }],
		trackingUrl: TRACKING_URL,
	};

	// When: unimplemented runs
	const thrown = assertThrows(
		() => unimplemented(options),
		Panic,
		undefined,
		"unimplemented should panic",
	);

	// Then: it is a distinct panic with the same message layout
	assertEquals(
		thrown.name,
		"Panic (workflow/Unimplemented)",
		"an unimplemented panic should be named after unimplemented",
	);

	assertEquals(
		thrown.message,
		[
			"a code path that is deliberately not implemented was executed",
			`Unimplemented: ${DESCRIPTION} (tracked at ${TRACKING_URL})`,
			"  - [ ] decide on a policy",
		].join("\n"),
		"the message should follow todo's layout under unimplemented's header and label",
	);

	assert(
		isUnimplementedPanic(thrown),
		"isUnimplementedPanic should recognize unimplemented's panic",
	);

	assertEquals(
		Issue.fromMini(thrown.cause).value().description,
		DESCRIPTION,
		"the cause should keep the description",
	);
});

Deno.test("todo and unimplemented panic with a workflow issue as the cause", () => {
	/** The description both helpers are given. */
	const DESCRIPTION = "retry on timeout";

	/** The cause record both issues hold: the description, nothing else given. */
	const RECORD: TodoCause = {
		description: DESCRIPTION,
		subtasks: [],
		trackingUrl: undefined,
	};

	// Given: a description
	const options: TodoOptions = { description: DESCRIPTION };

	// When: todo and unimplemented run with it
	const thrown = [
		assertThrows(() => todo(options), Panic, undefined, "todo should panic"),
		assertThrows(
			() => unimplemented(options),
			Panic,
			undefined,
			"unimplemented should panic",
		),
	];

	// Then: each cause is an issue with the helper's code, its header as the
	// message, and the cause record as its value; the panic is named after it
	const read = thrown.map((panic) => {
		const cause = readIssue(panic.cause);
		return [panic.name, cause?.code(), cause?.message(), cause?.value()];
	});

	assertEquals(
		read,
		[
			["Panic (workflow/Todo)", "workflow/Todo", TODO_HEADER, RECORD],
			[
				"Panic (workflow/Unimplemented)",
				"workflow/Unimplemented",
				"a code path that is deliberately not implemented was executed",
				RECORD,
			],
		],
		"each panic should be named after its issue's code, and the issue hold the header and the cause record",
	);
});

Deno.test("the guards tell todo, unimplemented and other panics apart", () => {
	// Given: a todo panic and an unimplemented panic
	const fromTodo = assertThrows(() => todo(), "todo should panic");
	const fromUnimplemented = assertThrows(
		() => unimplemented(),
		"unimplemented should panic",
	);

	// Given: a hand-built Panic named Todo whose cause is no issue
	const unissued = new Panic<TodoCause>({
		name: "Todo",
		message: "",
		cause: { description: undefined, subtasks: [], trackingUrl: undefined },
	});

	// When: asking each guard about each value
	const verdicts = [fromTodo, fromUnimplemented, unissued, "Todo"].map(
		(value) => {
			return [isTodoPanic(value), isUnimplementedPanic(value)];
		},
	);

	// Then: each guard accepts only its own helper's panic
	assertEquals(
		verdicts,
		[
			[true, false],
			[false, true],
			[false, false],
			[false, false],
		],
		"each guard should accept its own helper's panic, and no panic without an issue cause, nor a string",
	);
});

Deno.test("options cannot override the panic's name", () => {
	// Given: options carrying a name, passed through a wider variable
	const options = { description: "d", name: "Evil" };

	// When: todo and unimplemented run with them
	const fromTodo = assertThrows(
		() => todo(options),
		Panic,
		undefined,
		"todo should panic",
	);
	const fromUnimplemented = assertThrows(
		() => unimplemented(options),
		Panic,
		undefined,
		"unimplemented should panic",
	);

	// Then: the names stay the helpers' own, and the cause has no name
	assertEquals(
		fromTodo.name,
		"Panic (workflow/Todo)",
		"a name in todo's options should not rename its panic",
	);

	assertEquals(
		fromUnimplemented.name,
		"Panic (workflow/Unimplemented)",
		"a name in unimplemented's options should not rename its panic",
	);

	assertFalse(
		"name" in Object(readIssue(fromTodo.cause)?.value()),
		"the cause should not carry the options' name",
	);
});

Deno.test("todo never throws while building its message", () => {
	// Given: untyped input whose description's toString throws
	const hostile = JSON.parse('{ "description": {} }');
	hostile.description.toString = (): never => {
		throw new Error("toString ran");
	};

	// When: todo runs
	const thrown = assertThrows(
		() => todo(hostile),
		Panic,
		undefined,
		"todo should panic, not rethrow what toString threw",
	);

	// Then: it still panics as a todo, with the description rendered safely
	assertEquals(
		thrown.message,
		`${TODO_HEADER}\nTodo: { toString: [Function: (anonymous)] }`,
		"a description whose toString throws should be rendered as a value instead",
	);
});

Deno.test("a runtime's hook and catchUnwind see a todo panic", () => {
	/** The description the hook records. */
	const DESCRIPTION = "later";

	// Given: a runtime whose hook records what it sees
	const runtime = definePanicRuntime();
	const seen: string[] = [];
	runtime.setHook(({ payload }) => {
		if (isTodoPanic(payload)) {
			seen.push(Issue.fromMini(payload.cause).value().description ?? "");
		}
	});

	// When: todo runs inside the boundary
	const result = runtime
		.catchUnwind(() => todo({ description: DESCRIPTION }))
		.poll()
		.expectReady("the work is sync");
	// {}

	// Then: the hook saw it once, and the boundary settled it as Panicked
	assertEquals(
		seen,
		[DESCRIPTION],
		"the hook should have seen the todo panic once",
	);

	assert(
		result.isPanicked(),
		"the boundary should settle a todo panic as Panicked",
	);

	assert(
		isTodoPanic(result.unwrapPanicked()),
		"the Panicked payload should be the todo panic",
	);
});

Deno.test("todo and its guards have exact types", () => {
	// Given: a caught value
	const value: unknown = assertThrows(() => todo(), "todo should panic");

	// When: the guards narrow it

	// Then: each narrows to a Panic of a mini issue of its cause (another
	// copy's issue has no methods), and the helpers return never
	if (isTodoPanic(value)) {
		assertType<IsExact<typeof value, Panic<mini.Issue<TodoCause>>>>(true);
	}
	if (isUnimplementedPanic(value)) {
		assertType<IsExact<typeof value, Panic<mini.Issue<UnimplementedCause>>>>(
			true,
		);
	}
	assertType<IsExact<ReturnType<typeof todo>, never>>(true);
	assertType<IsExact<ReturnType<typeof unimplemented>, never>>(true);
	assertType<
		IsExact<
			TodoCause,
			{
				readonly description: string | undefined;
				readonly subtasks: readonly Subtask[];
				readonly trackingUrl: URL | undefined;
			}
		>
	>(true);
});

Deno.test("todo rejects options it does not define", () => {
	// Given: calls that must not compile, never run
	const neverRun = (): void => {
		// When: passing a name, a string URL or a subtask without a description

		// Then: each is a type error
		// @ts-expect-error options have no name: they cannot rename the panic
		todo({ name: "Evil" });
		// @ts-expect-error the tracking URL is a URL, not a string
		todo({ trackingUrl: "https://example.com" });
		// @ts-expect-error a subtask needs a description
		todo({ subtasks: [{ complete: true }] });
		// @ts-expect-error an absent field is left out, not set to undefined
		unimplemented({ description: undefined });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});

Deno.test("a todo panic widens to a Panic of unknown, never the reverse", () => {
	// Given: a narrowed todo panic
	const narrow = assertThrows(() => todo(), "todo should panic");

	assert(isTodoPanic(narrow), "todo's panic should narrow to a todo panic");

	// Given: a Panic of unknown cause
	const wide = new Panic<unknown>({ message: "", cause: 1 });

	// When: assigning between them both ways
	const widened: Panic<unknown> = narrow;
	// @ts-expect-error a Panic of unknown cause is not a todo panic
	const narrowed: Panic<mini.Issue<TodoCause>> = wide;
	const widenedAgain: Panic<unknown> = narrow;

	// Then: only widening compiles
	assertEquals(
		[widened, widenedAgain].length,
		2,
		"both widenings should compile",
	);

	assertEquals(
		narrowed,
		wide,
		"the rejected narrowing should still run as a plain assignment",
	);
});

Deno.test("todo lists at most fifty subtasks in its message", () => {
	/** How many subtasks the caller lists. */
	const SUBTASKS = 100_000;

	/** How many of them the message lists. */
	const LISTED = 50;

	// Given: a hundred thousand subtasks
	const subtasks = Array.from({ length: SUBTASKS }, (_, index) => {
		return { description: `step ${index}` };
	});

	// When: todo runs
	const thrown = assertThrows(
		() => todo({ subtasks }),
		Panic,
		undefined,
		"todo should panic",
	);

	// Then: the message lists fifty and counts the rest; the cause keeps all
	const lines = thrown.message.split("\n");

	// The header line, the listed subtasks, and the line counting the rest
	assertEquals(
		lines.length,
		LISTED + 2,
		"the message should hold the header, fifty subtasks and a count",
	);

	assertEquals(
		lines[LISTED],
		`  - [ ] step ${LISTED - 1}`,
		"the last listed subtask should be the fiftieth",
	);

	assertEquals(
		lines[LISTED + 1],
		`  … ${SUBTASKS - LISTED} more subtasks`,
		"the last line should count the subtasks left out",
	);

	assert(isTodoPanic(thrown), "todo's panic should be a todo panic");

	assertEquals(
		Issue.fromMini(thrown.cause).value().subtasks.length,
		SUBTASKS,
		"the cause should keep every subtask",
	);
});

Deno.test("todo cuts a huge description", () => {
	/** The description's length, 5 MB. */
	const LENGTH = 5_000_000;

	/** How many characters of a description the message keeps. */
	const KEPT = 1000;

	// Given: a 5 MB description
	const description = "d".repeat(LENGTH);

	// When: todo runs
	const thrown = assertThrows(
		() => todo({ description }),
		Panic,
		undefined,
		"todo should panic",
	);

	// Then: the message holds the first thousand characters and a count
	assertEquals(
		thrown.message.split("\n")[1],
		`Todo: ${"d".repeat(KEPT)}… ${LENGTH - KEPT} more chars`,
		"the description line should keep a thousand characters and count the rest",
	);
});

Deno.test("todo's checklist is a frozen copy of the caller's", () => {
	/** The one subtask's description, before the caller changes it. */
	const SUBTASK = "a";

	// Given: a mutable checklist
	const subtasks = [{ description: SUBTASK, complete: true }];

	// When: todo panics, and the caller changes its array afterwards
	const thrown = assertThrows(
		() => todo({ subtasks }),
		Panic,
		undefined,
		"todo should panic",
	);
	subtasks.push({ description: "b", complete: false });
	const first = subtasks[0];
	if (first !== undefined) {
		first.description = "changed";
	}

	// Then: the cause kept the checklist as it was, frozen
	assert(isTodoPanic(thrown), "todo's panic should be a todo panic");

	assertEquals(
		Issue.fromMini(thrown.cause).value().subtasks,
		[{ description: SUBTASK, complete: true }],
		"the cause should keep the checklist as it was when todo ran",
	);

	assert(
		Object.isFrozen(Issue.fromMini(thrown.cause).value().subtasks),
		"the cause's checklist should be frozen",
	);

	assert(
		Issue.fromMini(thrown.cause)
			.value()
			.subtasks.every((subtask) => Object.isFrozen(subtask)),
		"each subtask in the cause should be frozen",
	);
});
