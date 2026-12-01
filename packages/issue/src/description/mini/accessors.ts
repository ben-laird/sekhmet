/**
 * Reading an issue: its wording (`code`, `message`, `hint`, `docs`) and its
 * `value`.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Issue } from "./core.ts";

/**
 * The issue's permanent name, such as `config/NotFound`.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its code
 */
export function code<T>(self: Issue<T>): string {
	return getStructParams(self).code;
}

/**
 * What went wrong, in a sentence.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its message
 */
export function message<T>(self: Issue<T>): string {
	return getStructParams(self).message;
}

/**
 * What to do about the issue, if it was given one.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its hint, or `undefined`
 */
export function hint<T>(self: Issue<T>): string | undefined {
	return getStructParams(self).hint;
}

/**
 * A link to more about the issue, if it was given one.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its docs link, or `undefined`
 */
export function docs<T>(self: Issue<T>): string | undefined {
	return getStructParams(self).docs;
}

/**
 * The typed facts about the problem. An issue has no state, so they are always
 * there: a `T`, not an `Option<T>`.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its value
 */
export function value<T>(self: Issue<T>): T {
	return getStructParams(self).value;
}
