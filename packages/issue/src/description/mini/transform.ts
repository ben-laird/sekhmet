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
 * Wraps the issue as the cause of a new one with the given wording: the new
 * issue's value is `{ cause: self }`.
 *
 * @template T The typed facts about the problem
 * @param self The issue to wrap
 * @param wording The new issue's code, message, hint and docs
 * @returns A new issue whose value holds `self` as its cause
 */
export function wrap<T>(
	self: Issue<T>,
	wording: IssueWording,
): Issue<Wrapped<T>> {
	return issue({ ...wording, value: { cause: self } });
}
