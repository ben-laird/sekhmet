/**
 * `todo` and `unimplemented`: panics that mark code that does not exist.
 * `todo` is work still to do; `unimplemented` is a path deliberately left
 * unsupported. Both describe the work with an optional description, a
 * tracking URL and a checklist of subtasks.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option";
import {
	BOOLEAN,
	type InfoField,
	type InfoShape,
	matchesShape,
	OPTIONAL_URL,
	STRING,
} from "../workflow-panic/info-shape.ts";
import {
	flagField,
	guardedMessage,
	listField,
	textField,
	urlField,
} from "../workflow-panic/read.ts";
import {
	messageLines,
	raiseWorkflowPanic,
	workflowInfo,
} from "../workflow-panic/workflow-panic.ts";

/** One item of a {@linkcode todo}'s or {@linkcode unimplemented}'s checklist. */
export interface Subtask {
	/** What the subtask does */
	readonly description: string;
	/** Whether it is done; absent means not done */
	readonly complete?: boolean;
}

/** What {@linkcode todo} is given about the missing work. Every part is optional. */
export interface TodoOptions {
	/** What is missing */
	readonly description?: string;
	/** The checklist of subtasks, rendered `- [x]` when complete, else `- [ ]` */
	readonly subtasks?: readonly Subtask[];
	/** Where the work is tracked, such as an issue */
	readonly trackingUrl?: URL;
}

/** What {@linkcode unimplemented} is given; the same shape as {@linkcode TodoOptions}. */
export type UnimplementedOptions = TodoOptions;

/**
 * The value of the issue that causes the panic {@linkcode todo} throws: its
 * options, with absent parts as `undefined` and an absent checklist as `[]`.
 * The checklist is a frozen copy, with each subtask's `complete` spelled out
 * as `true` or `false`, so changing the caller's array later does not change
 * it.
 */
export interface TodoInfo {
	/** What is missing, if given */
	readonly description: string | undefined;
	/** The checklist, empty when none was given */
	readonly subtasks: readonly Subtask[];
	/** Where the work is tracked, if given */
	readonly trackingUrl: URL | undefined;
}

/** The value of the issue that causes the panic {@linkcode unimplemented} throws; the same shape as {@linkcode TodoInfo}. */
export type UnimplementedInfo = TodoInfo;

/**
 * Panics as `Panic (workflow/Todo)`: this code path is not written yet, but
 * will be. Use it as a placeholder while building; `deno task ci` rejects
 * importing it in published package source.
 *
 * The panic's cause is an issue with the code `workflow/Todo`, whose message
 * is the header and whose value is the {@linkcode TodoInfo}.
 *
 * The panic's message opens with the header, then the description with its
 * tracking URL, then the checklist; absent parts leave no line behind:
 *
 * ```txt
 * a code path that is not implemented yet was executed
 * Todo: parse the config file (tracked at https://example.com/issues/1)
 *   - [x] read the file
 *   - [ ] validate it
 * ```
 *
 * With a tracking URL but no description, the URL gets a line of its own:
 * `Tracked at https://example.com/issues/1`. The message lists at most fifty
 * subtasks, then `… N more subtasks`; the issue's value keeps them all.
 *
 * @param options What is missing, all optional
 * @returns Never; it always panics
 *
 * @example
 * ```ts
 * import { Panic } from "@sekhmet/panic";
 * import { todo, todoInfo } from "@sekhmet/workflow/todo";
 * import { assertEquals, assertThrows } from "@std/assert";
 *
 * function parseConfig(_text: string): Record<string, string> {
 *   return todo({
 *     description: "parse the config file",
 *     subtasks: [{ description: "read the file", complete: true }],
 *   });
 * }
 *
 * const thrown = assertThrows(() => parseConfig("port = 80"), Panic);
 * assertEquals(thrown.name, "Panic (workflow/Todo)");
 * const info = todoInfo(thrown).expect("a todo panic");
 * assertEquals(info.description, "parse the config file");
 * ```
 */
export function todo(options: TodoOptions = {}): never {
	return raiseWorkPanic({ kind: "Todo", options });
}

/**
 * Panics as `Panic (workflow/Unimplemented)`: this code path is deliberately
 * not supported, and is not planned. Unlike {@linkcode todo}, it may ship.
 *
 * Its cause is an issue with the code `workflow/Unimplemented`, and its
 * message has the same layout as {@linkcode todo}'s, under its own header
 * and label:
 *
 * ```txt
 * a code path that is deliberately not implemented was executed
 * Unimplemented: writing to a read-only store
 * ```
 *
 * @param options What is not supported, all optional
 * @returns Never; it always panics
 *
 * @example
 * ```ts
 * import { Panic } from "@sekhmet/panic";
 * import {
 *   unimplemented,
 *   unimplementedInfo,
 * } from "@sekhmet/workflow/todo";
 * import { assert, assertEquals, assertThrows } from "@std/assert";
 *
 * const readOnlyStore = {
 *   get: (key: string): string => key,
 *   set: (_key: string, _value: string): void => {
 *     unimplemented({ description: "writing to a read-only store" });
 *   },
 * };
 *
 * const thrown = assertThrows(() => readOnlyStore.set("a", "b"), Panic);
 * assert(unimplementedInfo(thrown).isSome());
 * assertEquals(
 *   thrown.message,
 *   "a code path that is deliberately not implemented was executed\n" +
 *     "Unimplemented: writing to a read-only store",
 * );
 * ```
 */
export function unimplemented(options: UnimplementedOptions = {}): never {
	return raiseWorkPanic({ kind: "Unimplemented", options });
}

/**
 * The {@linkcode TodoInfo} of the panic {@linkcode todo} throws: `Some` when
 * `thrown` is a `Panic` whose cause is an issue with the code
 * `workflow/Todo`, holding the issue's value, and `None` for anything else.
 * It recognizes a panic and an issue from another copy of their packages
 * too, and never throws; a cause that can't be read makes it `None`, as does
 * an issue whose value lacks {@linkcode TodoInfo}'s fields and types. Any
 * `Panic` with such a cause passes, even one built by hand.
 *
 * @param thrown Any caught value
 * @returns `Some` of the panic's info if `thrown` is a `todo` panic,
 *   otherwise `None`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { todo, todoInfo } from "@sekhmet/workflow/todo";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * const unfinished: string[] = [];
 * runtime.setHook(({ payload }) => {
 *   const info = todoInfo(payload);
 *   if (info.isSome()) unfinished.push(info.unwrap().description ?? "");
 * });
 *
 * runtime.catchUnwind(() => todo({ description: "retry on timeout" }));
 *
 * assertEquals(unfinished, ["retry on timeout"]);
 * ```
 */
export function todoInfo(thrown: unknown): Option<TodoInfo> {
	return workflowInfo({
		value: thrown,
		code: "workflow/Todo",
		isInfo: isTodoInfo,
	});
}

/**
 * The {@linkcode UnimplementedInfo} of the panic {@linkcode unimplemented}
 * throws: `Some` when `thrown` is a `Panic` whose cause is an issue with the
 * code `workflow/Unimplemented`, from any copy, and `None` otherwise. It
 * never throws, and, like {@linkcode todoInfo}, accepts any `Panic` with
 * such a cause whose value has the info's fields and types.
 *
 * @param thrown Any caught value
 * @returns `Some` of the panic's info if `thrown` is an `unimplemented`
 *   panic, otherwise `None`
 *
 * @example
 * ```ts
 * import {
 *   todoInfo,
 *   unimplemented,
 *   unimplementedInfo,
 * } from "@sekhmet/workflow/todo";
 * import { assert, assertThrows } from "@std/assert";
 *
 * const thrown = assertThrows(() => unimplemented());
 *
 * assert(unimplementedInfo(thrown).isSome());
 * assert(todoInfo(thrown).isNone());
 * ```
 */
export function unimplementedInfo(thrown: unknown): Option<UnimplementedInfo> {
	return workflowInfo({
		value: thrown,
		code: "workflow/Unimplemented",
		isInfo: isTodoInfo,
	});
}

/** The header line of each kind of missing work. */
const HEADERS = {
	Todo: "a code path that is not implemented yet was executed",
	Unimplemented:
		"a code path that is deliberately not implemented was executed",
} as const satisfies Record<WorkKind, string>;

/** Which kind of missing work a panic marks: its code's name and its label. */
type WorkKind = "Todo" | "Unimplemented";

function raiseWorkPanic({
	kind,
	options,
}: {
	kind: WorkKind;
	options: TodoOptions;
}): never {
	const info: TodoInfo = {
		description: textField({ from: options, key: "description" }),
		subtasks: Object.freeze(
			listField({ from: options, key: "subtasks" }).map(subtaskOf),
		),
		trackingUrl: urlField({ from: options, key: "trackingUrl" }),
	};
	return raiseWorkflowPanic({
		code: `workflow/${kind}`,
		header: HEADERS[kind],
		message: guardedMessage({
			header: HEADERS[kind],
			build: () => workMessage({ kind, info }),
		}),
		value: info,
	});
}

/** A frozen subtask copied out of the caller's checklist, read without throwing. */
function subtaskOf(item: unknown): Subtask {
	return Object.freeze({
		description: textField({ from: item, key: "description" }) ?? "",
		complete: flagField({ from: item, key: "complete" }),
	});
}

function workMessage({
	kind,
	info: { description, subtasks, trackingUrl },
}: {
	kind: WorkKind;
	info: TodoInfo;
}): string {
	const hidden = subtasks.length - MAX_SUBTASK_LINES;
	return messageLines([
		HEADERS[kind],
		workLine({ kind, description, trackingUrl }),
		...subtasks.slice(0, MAX_SUBTASK_LINES).map((subtask) => {
			return `  - [${subtask.complete ? "x" : " "}] ${subtask.description}`;
		}),
		hidden > 0 ? `  … ${hidden} more subtasks` : undefined,
	]);
}

/** How many subtasks a message lists; the info keeps them all. */
const MAX_SUBTASK_LINES = 50;

/** What a {@linkcode Subtask} is, field by field, for the accessors. */
const SUBTASK_SHAPE: InfoShape = {
	kind: "record",
	fields: {
		description: { shape: STRING },
		complete: { shape: BOOLEAN, optional: true },
	} satisfies Record<keyof Subtask, InfoField>,
};

/** What a {@linkcode TodoInfo} is, field by field, for the accessors. */
const TODO_INFO_SHAPE: InfoShape = {
	kind: "record",
	fields: {
		description: { shape: { kind: "orUndefined", shape: STRING } },
		subtasks: { shape: { kind: "array", items: SUBTASK_SHAPE } },
		trackingUrl: { shape: OPTIONAL_URL },
	} satisfies Record<keyof TodoInfo, InfoField>,
};

/** Whether `value` has {@linkcode TodoInfo}'s fields and types; it may throw. */
function isTodoInfo(value: unknown): value is TodoInfo {
	return matchesShape({ value, shape: TODO_INFO_SHAPE });
}

/** `Todo: <description> (tracked at <url>)`, `Tracked at <url>`, or nothing. */
function workLine({
	kind,
	description,
	trackingUrl,
}: {
	kind: WorkKind;
	description: string | undefined;
	trackingUrl: URL | undefined;
}): string | undefined {
	const url = trackingUrl?.href;
	if (description === undefined) {
		return url === undefined ? undefined : `Tracked at ${url}`;
	}
	const suffix = url === undefined ? "" : ` (tracked at ${url})`;
	return `${kind}: ${description}${suffix}`;
}
