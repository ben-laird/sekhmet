/**
 * The {@linkcode Issue} class and the {@linkcode issue} constructor.
 *
 * @module
 */

import { Struct } from "@sekhmet/primordials/struct";

/**
 * The words that describe an issue to a person: a permanent `code`, a
 * `message`, and an optional `hint` and `docs` link.
 */
export interface IssueWording {
	/** The issue's permanent name, such as `config/NotFound` */
	readonly code: string;
	/** What went wrong, in a sentence */
	readonly message: string;
	/** What to do about it */
	readonly hint?: string;
	/** A link to more about it */
	readonly docs?: string;
}

/**
 * What {@linkcode issue} takes: the issue's value and its wording.
 *
 * @template T The typed facts about the problem
 */
export interface IssueInput<T> extends IssueWording {
	/** The typed facts about the problem */
	readonly value: T;
}

/**
 * What an {@linkcode Issue} holds: what it was given, its value and its
 * wording, none of which ever changes.
 *
 * @template T The typed facts about the problem
 */
export interface IssueParams<T> extends IssueInput<T> {}

/**
 * One occurrence of something going wrong, described: a permanent `code`, a
 * `message`, an optional `hint` and `docs` link, and its value, the typed
 * facts about the problem.
 *
 * An issue is a plain description. It never changes, so it is covariant in
 * `T`: an `Issue<{ readonly path: string }>` is an `Issue<unknown>`. Getting
 * past the problem is someone else's job, and its result is theirs to hold.
 *
 * A cause is not a field: an issue caused by another holds it in its value,
 * as in `Issue<{ readonly cause: Issue<Path> }>`. `wrap` builds that shape,
 * and `render` follows it.
 *
 * @template T The typed facts about the problem
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { code, issue, value } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({
 * 	value: { path: "app.json" },
 * 	code: "config/NotFound",
 * 	message: "No config file at `app.json`.",
 * 	hint: "Create one, or run with the default config.",
 * });
 *
 * assertEquals(code(notFound), "config/NotFound");
 * assertEquals(value(notFound), { path: "app.json" });
 * ```
 */
export class Issue<out T> extends Struct<IssueParams<T>> {}

/**
 * Creates an issue holding `value`, with the given wording.
 *
 * @template T The typed facts about the problem
 * @param input The issue's value and wording
 * @returns A new issue
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { hint, issue, value } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({
 * 	value: { path: "app.json" },
 * 	code: "config/NotFound",
 * 	message: "No config file at `app.json`.",
 * });
 *
 * assertEquals(value(notFound), { path: "app.json" });
 * assertEquals(hint(notFound), undefined);
 * ```
 */
export function issue<T>(input: IssueInput<T>): Issue<T> {
	return new Issue<T>({ ...input });
}
