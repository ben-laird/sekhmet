/**
 * Main's `failFast`, which the main `Receiver` borrows as a method: mini's,
 * ending with main `Result`s.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import { liftFailures } from "@/src/receiver/mini/failure.ts";
import { Receiver as MainReceiver } from "./receiver.ts";

/**
 * Lifts a stream of `Result`s into a stream that can fail, as mini's
 * `failFast` does, ending with main `Result`s: each `Ok`'s value passes,
 * and the first `Err` ends the output with `Ended(Ok(Err(error)))` and
 * stops it hearing `self`. `self`'s own end passes as `Ok`
 * (`Ended(Ok(Ok(end)))`), and a panic passes as it is.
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
 * @returns A receiver of the `Ok` values, whose end is a main `Result`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Err, Ok, type Result } from "@sekhmet/enum/result";
 * import { channel, type Ending, type Receiver } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<Result<number, string>>({
 * 	panics: definePanicRuntime(),
 * });
 * const prices: Receiver<number, Result<Ending, string>> = receiver.failFast();
 * const values = prices.values();
 *
 * sender.send(Ok(1));
 * sender.send(Err("offline"));
 * const heard: number[] = [];
 * for await (const price of values) heard.push(price);
 * assertEquals(heard, [1]);
 * assertEquals((await values.ended.wait()).unwrap().unwrapErr(), "offline");
 * ```
 */
export function failFast<T, E, R>(
	self: Receiver<Result<T, E>, R>,
): MainReceiver<T, Result<R, E>> {
	// Explicit: TypeScript can match a generic R against the Result overload
	return MainReceiver.fromMini<T, Result<R, E>>(
		liftFailures({
			source: self,
			ok: (end: R) => Ok<R, E>(end),
			err: (error: E) => Err<R, E>(error),
		}),
	);
}
