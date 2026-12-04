/**
 * `readIssue`: a value read once as an issue, from this copy of the package
 * or another.
 *
 * @module
 */

import { type Issue, issue } from "./core.ts";
import { readParams } from "./shape.ts";

/**
 * Reads `value` as an issue, once: when it has an issue's shape (as
 * `isIssue` checks), returns a new issue of this copy holding what each
 * field held at that one read, and `undefined` otherwise. It never throws.
 *
 * Use it on a value you didn't build, such as a caught panic's cause. A
 * value from another copy, or one behind getters or a Proxy, can answer
 * `isIssue` one way and a later read another; the snapshot can't, so its
 * `code` and `render` are always what was read. It is always a new issue,
 * never `value` itself, and shares `value`'s value (the typed facts, not
 * copied), so `render` treats the two as one issue: a chain that leads back
 * to the original prints it once. To render a value you hold, `render` reads
 * once by itself, so `isIssue` then `render` needs no snapshot.
 *
 * It reads the layout of issue 0.6.0 and later; an older issue (which held a
 * state, not a value) reads as `undefined`.
 *
 * @param value Any value
 * @returns A snapshot of the issue, or `undefined` when it isn't one
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { code, issue, readIssue } from "@sekhmet/issue/issue/mini";
 *
 * const cause: unknown = issue({ value: "app.json", code: "config/NotFound", message: "No config file." });
 * const snapshot = readIssue(cause);
 *
 * assertEquals(snapshot === undefined ? undefined : code(snapshot), "config/NotFound");
 * assertEquals(readIssue(new Error("No config file.")), undefined);
 * ```
 */
export function readIssue(value: unknown): Issue<unknown> | undefined {
	const params = readParams(value);
	if (params === undefined) return undefined;

	return issue(params);
}
