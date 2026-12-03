/**
 * `raiseToPanic`: an issue as the cause of a panic.
 *
 * @module
 */

import { panic } from "@sekhmet/primordials/panic";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Issue } from "./core.ts";

/** What {@linkcode raiseToPanic} takes besides the issue. */
export interface RaiseToPanicOptions {
	/** The panic's message, in place of the issue's */
	readonly message?: string;
}

/**
 * Panics with the issue as the cause: throws a `Panic` (from
 * `@sekhmet/primordials/panic`, which `@sekhmet/panic` re-exports) whose
 * name is the issue's code, so it reads `Panic (<code>)`, and whose message
 * is the issue's, unless `options` gives one.
 *
 * A panic means a broken invariant. Use this when the issue describes one;
 * hand an issue back in an `Err` for an expected failure instead.
 *
 * @template T The typed facts about the problem
 * @param self The issue that describes the broken invariant
 * @param options The panic's message, when it should differ from the issue's
 * @returns Never: it always throws
 *
 * @example
 * ```ts
 * import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { issue, raiseToPanic } from "@sekhmet/issue/issue/mini";
 *
 * const noRegion = issue({
 * 	value: { region: "eu-west" },
 * 	code: "limits/NoRegion",
 * 	message: "No rate limit for `eu-west`.",
 * });
 *
 * const thrown = assertThrows(() => raiseToPanic(noRegion), Panic);
 *
 * assertEquals(thrown.name, "Panic (limits/NoRegion)");
 * assertEquals(thrown.message, "No rate limit for `eu-west`.");
 * assertStrictEquals(thrown.cause, noRegion);
 * ```
 */
export function raiseToPanic<T>(
	self: Issue<T>,
	options?: RaiseToPanicOptions,
): never {
	const { code, message } = getStructParams(self);

	return panic({
		name: code,
		message: options?.message ?? message,
		cause: self,
	});
}
