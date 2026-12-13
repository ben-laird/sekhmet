/**
 * Scoping work in a realm: `untrack` (reads that subscribe to nothing).
 *
 * @module
 */

import { type Realm, stateOf, within } from "./realm.ts";

/**
 * Runs `read` without tracking: the signals and memos it reads don't
 * become sources of the computation running now.
 *
 * @template T What `read` returns
 * @param options The realm, and the reads
 * @returns What `read` returned
 *
 * @example
 * ```ts
 * import { memo, realm, signal, untrack } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const query = signal({ realm: world, initial: "a" });
 * const page = signal({ realm: world, initial: 1 });
 * const url = memo({
 * 	realm: world,
 * 	compute: () => `${query.get()}@${untrack({ realm: world, read: () => page.get() })}`,
 * });
 *
 * assertEquals(url.get(), "a@1");
 * page.set(2);
 * assertEquals(url.get(), "a@1", "an untracked read should not recompute the memo");
 * ```
 */
export function untrack<T>({
	realm,
	read,
}: {
	readonly realm: Realm;
	readonly read: () => T;
}): T {
	const state = stateOf(realm);
	return within({
		state,
		frame: { ...state.frame, run: undefined },
		run: read,
	});
}
