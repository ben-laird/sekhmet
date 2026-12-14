/**
 * Main's `firstWhere`, which the main `Receiver` borrows as a method:
 * mini's, settling a main `Vow` of a main `Outcome` of a main `Result`.
 *
 * @module
 */

import { Result } from "@sekhmet/enum/result";
import { Outcome } from "@sekhmet/panic/outcome";
import { map as mapOutcome } from "@sekhmet/panic/outcome/mini";
import { Vow } from "@sekhmet/vow";
import { map as mapVow } from "@sekhmet/vow/mini";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import { firstWhere as firstWhereMini } from "@/src/receiver/mini/first-where.ts";

/**
 * Waits for the first value that satisfies a type-guard predicate, narrowed
 * to the type it guards. It settles as the other form does: `Ok(Ok(value))`,
 * `Ok(Err(end))`, or `Panicked(payload)`, all main.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type the predicate guards
 * @param self The receiver
 * @param predicate Tests each value
 * @returns A main `Vow` of `Ok(Ok(value))` for the first value that
 *   passes, `Ok(Err(end))` if the stream ends first, or `Panicked(payload)`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * type Job =
 * 	| { readonly kind: "running"; readonly percent: number }
 * 	| { readonly kind: "finished"; readonly url: string };
 * // {}
 *
 * const { sender, receiver } = channel<Job>({ panics: definePanicRuntime() });
 * const finished = receiver.firstWhere(
 * 	(job): job is Extract<Job, { kind: "finished" }> => job.kind === "finished",
 * );
 * sender.send({ kind: "running", percent: 50 });
 * sender.send({ kind: "finished", url: "/report.pdf" });
 *
 * const job = (await finished.wait()).unwrap().unwrap();
 * assertEquals(job.url, "/report.pdf");
 * ```
 */
export function firstWhere<T, R, U extends T>(
	self: Receiver<T, R>,
	predicate: (value: T) => value is U,
): Vow<Outcome<Result<U, R>>>;
/**
 * Waits for the first value that satisfies a predicate, as mini's
 * `firstWhere` does, settling a main `Vow` of a main `Outcome` of a main
 * `Result`. Reach for it to turn a stream into a moment: the first `ready`
 * event, the first reading over a threshold, the moment a cursor catches
 * up.
 *
 * It says how the wait ended in its type, as fallible work under a
 * boundary does:
 *
 * - **`Ok(Ok(value))`**: the first value that passed. Then it closes its
 *   subscription and lets go of `self`; `self` and its other subscribers
 *   flow on.
 * - **`Ok(Err(end))`**: the stream ended before a value passed, with `end`
 *   as is: `Done()`, `Closed({ by })`, or `failFast`'s `Err(error)`.
 *   Closing `self` gives up the wait this way, with
 *   `Closed({ by: "receiver" })`.
 * - **`Panicked(payload)`**: a panic upstream, or a predicate that throws
 *   (reported once, as `filter`'s is).
 *
 * It subscribes when called and hears only what comes after: a stream
 * that already ended settles during the call, with its end, but a value
 * sent before the call is never seen. When the condition may already
 * hold, check the current state first and wait only if it doesn't. A
 * stream that never ends and never passes a value leaves the `Vow`
 * pending, and holds one observer of `self` until then.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param predicate Tests each value
 * @returns A main `Vow` of `Ok(Ok(value))` for the first value that
 *   passes, `Ok(Err(end))` if the stream ends first, or `Panicked(payload)`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const caughtUp = receiver.firstWhere((offset) => offset >= 100);
 *
 * sender.send(40);
 * assertEquals(caughtUp.isPending(), true);
 *
 * sender.send(100);
 * assertEquals((await caughtUp.wait()).unwrap().unwrap(), 100);
 * ```
 *
 * @example The stream ends first
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const negative = receiver.firstWhere((n) => n < 0);
 *
 * sender.send(1);
 * sender.done();
 * const end = (await negative.wait()).unwrap().unwrapErr();
 * assertEquals(end.isDone(), true);
 * ```
 */
export function firstWhere<T, R>(
	self: Receiver<T, R>,
	predicate: (value: T) => boolean,
): Vow<Outcome<Result<T, R>>>;
export function firstWhere<T, R>(
	self: Receiver<T, R>,
	predicate: (value: T) => boolean,
): Vow<Outcome<Result<T, R>>> {
	return Vow.fromMini(
		mapVow(firstWhereMini(self, predicate), (outcome) => {
			return Outcome.fromMini(
				mapOutcome(outcome, (result) => Result.fromMini(result)),
			);
		}),
	);
}
