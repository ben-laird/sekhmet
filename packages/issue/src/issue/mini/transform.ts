/**
 * `wrap`: an issue as the cause of a new one.
 *
 * @module
 */

import { type Issue, type IssueWording, issue } from "./core.ts";

/**
 * The value of an issue made by {@linkcode wrap}: the issue it wraps.
 *
 * @template T The wrapped issue's value
 */
export interface Wrapped<T> {
	/** The issue that caused this one */
	readonly cause: Issue<T>;
}

/**
 * Wraps the issue as the cause of a new issue with the given wording: the
 * new issue's value is `{ cause: self }`.
 *
 * @template T The typed facts about the problem
 * @param self The issue to wrap
 * @param wording The new issue's code, message, hint and docs
 * @returns A new issue whose value holds `self` as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertStrictEquals } from "@std/assert";
 * import { code, issue, value, wrap } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * const loadFailed = wrap(notFound, {
 * 	code: "config/LoadFailed",
 * 	message: "Couldn't load the config.",
 * });
 *
 * assertEquals(code(loadFailed), "config/LoadFailed");
 * assertStrictEquals(value(loadFailed).cause, notFound);
 * ```
 */
export function wrap<T>(
	self: Issue<T>,
	wording: IssueWording,
): Issue<Wrapped<T>> {
	return issue<Wrapped<T>>({ ...wording, value: { cause: self } });
}
