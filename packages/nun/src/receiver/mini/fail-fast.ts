/**
 * Failures as ends: `failFast`.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import type { Receiver } from "./core.ts";
import { liftFailures } from "./failure.ts";

/**
 * Lifts a stream of `Result`s into a stream that can fail: each `Ok`'s
 * value passes, and the first `Err` ends the output with
 * `Ended(Ok(Err(error)))` and stops it hearing `self`. `self`'s own end
 * passes as `Ok` (`Ended(Ok(Ok(end)))`), and a panic passes as it is.
 *
 * A source that can fail sends `Result` values (`channel<Result<T, E>>`);
 * `failFast` is where an `Err` stops being a value and becomes the end.
 * Closing the output ends it with `Ok(end)` of the end closing `self`
 * would deliver.
 *
 * @template T The type of the `Ok` values
 * @template E The type of the errors
 * @template R The type of `self`'s end
 * @param self A receiver of `Result`s
 * @returns A receiver of the `Ok` values, whose end is a `Result`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
 * import { channel, failFast, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<Result<number, string>>({
 * 	panics: definePanicRuntime(),
 * });
 * const heard: string[] = [];
 * subscribe(failFast(receiver), (signal) => {
 * 	heard.push(unionKinds(signal));
 * 	match(signal)({
 * 		Next: (n) => void heard.push(String(n)),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * sender.send(Ok(1));
 * sender.send(Err("offline"));
 * sender.send(Ok(2));
 * assertEquals(heard, ["Next", "1", "Ended"]);
 * ```
 */
export function failFast<T, E, R>(
	self: Receiver<Result<T, E>, R>,
): Receiver<T, Result<R, E>> {
	return liftFailures({
		source: self,
		ok: (end: R) => Ok<R, E>(end),
		err: (error: E) => Err<R, E>(error),
	});
}
