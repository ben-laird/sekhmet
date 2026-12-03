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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { code, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(code(notFound), "config/NotFound");
 * ```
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, message } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(message(notFound), "No config file.");
 * ```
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { hint, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({
 * 	value: "app.json",
 * 	code: "config/NotFound",
 * 	message: "No config file.",
 * 	hint: "Create one.",
 * });
 *
 * assertEquals(hint(notFound), "Create one.");
 * ```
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
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { docs, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(docs(notFound), undefined);
 * ```
 */
export function docs<T>(self: Issue<T>): string | undefined {
	return getStructParams(self).docs;
}

/**
 * The issue's value: the typed facts about the problem.
 *
 * @template T The typed facts about the problem
 * @param self The issue to read
 * @returns Its value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, value } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: { path: "app.json" }, code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(value(notFound).path, "app.json");
 * ```
 */
export function value<T>(self: Issue<T>): T {
	return getStructParams(self).value;
}
