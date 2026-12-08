/**
 * `isIssue`: whether a value is an issue, from this copy of the package or
 * another.
 *
 * @module
 */

import type { Issue } from "./core.ts";
import { readParams } from "./shape.ts";

/**
 * Whether `value` is an issue, recognized by its shape rather than by
 * `instanceof`, so an issue built by another copy of this package (a second
 * version an app loads, say) is one too.
 *
 * An issue is a struct (its params under primordials' shared struct key)
 * whose params hold a string `code` and `message`, a `value`, and a `hint`
 * and `docs` that are strings when present. An enum, a vow or an effect
 * shares the key but not the shape, so it is not an issue. A value whose
 * reads throw, such as a hostile Proxy, is not one either, and no value makes
 * this throw.
 *
 * It narrows to the mini `Issue`: a match from another copy has no methods.
 * It recognizes the layout of issue 0.6.0 and later; an older issue (which
 * held a state, not a value) is not one.
 *
 * The answer holds for the reads it made. A value behind getters or a Proxy
 * can answer differently later, so to use a value you didn't build, read it
 * once with `readIssue` instead.
 *
 * @param value Any value
 * @returns Whether `value` has an issue's shape
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isIssue, issue } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 *
 * assertEquals(isIssue(notFound), true);
 * assertEquals(isIssue(new Error("No config file.")), false);
 * ```
 */
export function isIssue(value: unknown): value is Issue<unknown> {
	return readParams(value) !== undefined;
}
