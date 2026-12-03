/**
 * `raiseToPanic`: an issue as the cause of a panic.
 *
 * @module
 */

import { panic } from "@sekhmet/primordials/panic";
import type { Issue } from "./core.ts";
import { readParams, UNREADABLE_ISSUE_RAISED } from "./shape.ts";

/** What {@linkcode raiseToPanic} takes besides the issue. */
export interface RaiseToPanicOptions {
	/** The panic's message, in place of the issue's */
	readonly message?: string;
}

/**
 * The caller's message, read once; one that is missing, isn't a string or
 * can't be read counts as absent, so reading it never throws.
 */
function messageOf(
	options: RaiseToPanicOptions | undefined,
): string | undefined {
	if (options === undefined) return undefined;

	try {
		const message: unknown = Reflect.get(options, "message");
		return typeof message === "string" ? message : undefined;
	} catch {
		// A getter or Proxy trap threw: fall back as if no message were given
		return undefined;
	}
}

/**
 * Panics with the issue as the cause: throws a `Panic` (from
 * `@sekhmet/primordials/panic`, which `@sekhmet/panic` re-exports) whose
 * name is the issue's code, so it reads `Panic (<code>)` (just `Panic` when
 * the code is empty), and whose message is the issue's, unless `options`
 * gives one.
 *
 * It reads the issue and the options once each, and always throws a
 * `Panic`. Given an issue it can't read (another copy's, behind a getter or
 * Proxy that throws or changes its answer), the panic has no name, a message
 * saying so (or the caller's), and the value as its cause. A message it
 * can't read counts as absent.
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
	const message = messageOf(options);
	const params = readParams(self);
	if (params === undefined) {
		return panic({ message: message ?? UNREADABLE_ISSUE_RAISED, cause: self });
	}

	return panic({
		name: params.code,
		message: message ?? params.message,
		cause: self,
	});
}
