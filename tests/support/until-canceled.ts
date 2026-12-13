/**
 * An `@sekhmet/effect` effect that runs until its fiber is canceled, for a
 * long-running fiber such as a server loop or a worker.
 *
 * @module
 */

import { Async } from "@sekhmet/effect/continuation";
import { Effect } from "@sekhmet/effect/effect";

/**
 * An effect that suspends on async work that never resolves, so its fiber
 * runs until it is canceled. Canceling the fiber runs `onCancel` as the
 * async work's cleanup, before the fiber's joiners hear `Canceled`.
 *
 * @param options.onCancel The cleanup the fiber's cancel runs, once
 * @returns The effect, which never succeeds or fails on its own
 *
 * @example
 * ```ts ignore
 * const server = fork(runtime, untilCanceled({ onCancel: closeSocket }));
 *
 * server.cancel();
 * ```
 */
export function untilCanceled<T = never, E = never>({
	onCancel,
}: {
	readonly onCancel: () => void;
}): Effect<void, T, E> {
	return new Effect<void, T, E>(() => {
		return Async(() => {
			return () => onCancel();
		});
	});
}
