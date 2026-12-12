/**
 * Waiting for a condition: `firstWhere`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import {
	map as mapOutcome,
	type Outcome,
	Ok as Settled,
} from "@sekhmet/panic/outcome/mini";
import { type Vow, vowWithResolver } from "@sekhmet/vow/mini";
import { close, type Receiver, subscribe } from "./core.ts";
import { filter } from "./transform.ts";

/**
 * Waits for the first value that satisfies a type-guard predicate, narrowed
 * to the type it guards. It settles as the other form does: `Ok(Ok(value))`,
 * `Ok(Err(end))`, or `Panicked(payload)`.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type the predicate guards
 * @param self The receiver
 * @param predicate Tests each value
 * @returns A `Vow` of `Ok(Ok(value))` for the first value that passes,
 *   `Ok(Err(end))` if the stream ends first, or `Panicked(payload)`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { channel, firstWhere } from "@sekhmet/nun/receiver/mini";
 * import { expectReady } from "@sekhmet/enum/poll/mini";
 * import { poll } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * type Job =
 * 	| { readonly kind: "running"; readonly percent: number }
 * 	| { readonly kind: "finished"; readonly url: string };
 * // {}
 *
 * const { sender, receiver } = channel<Job>({ panics: definePanicRuntime() });
 * const finished = firstWhere(
 * 	receiver,
 * 	(job): job is Extract<Job, { kind: "finished" }> => job.kind === "finished",
 * );
 * sender.send({ kind: "running", percent: 50 });
 * sender.send({ kind: "finished", url: "/report.pdf" });
 *
 * const outcome = expectReady(poll(finished), "the job should have finished");
 * const url = match(outcome)({
 * 	Ok: (result) => {
 * 		return match(result)({ Ok: (job) => job.url, Err: () => "no report" });
 * 	},
 * 	Panicked: () => "a bug",
 * });
 * assertEquals(url, "/report.pdf");
 * ```
 */
export function firstWhere<T, R, U extends T>(
	self: Receiver<T, R>,
	predicate: (value: T) => value is U,
): Vow<Outcome<Result<U, R>>>;
/**
 * Waits for the first value that satisfies a predicate: a `Vow` that
 * settles with `Ok(Ok(value))` once one arrives. Reach for it to turn a
 * stream into a moment: the first `ready` event, the first reading over a
 * threshold, the moment a cursor catches up.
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
 * @returns A `Vow` of `Ok(Ok(value))` for the first value that passes,
 *   `Ok(Err(end))` if the stream ends first, or `Panicked(payload)`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, firstWhere } from "@sekhmet/nun/receiver/mini";
 * import { isOk } from "@sekhmet/panic/outcome/mini";
 * import { isPending, wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const caughtUp = firstWhere(receiver, (offset) => offset >= 100);
 *
 * sender.send(40);
 * assertEquals(isPending(caughtUp), true);
 *
 * sender.send(100);
 * const outcome = await wait(caughtUp);
 * assertEquals(isOk(outcome), true);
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
	const { vow, resolve } = vowWithResolver<Outcome<Result<T, R>>>();
	const passing = filter(self, predicate);
	subscribe(passing, (signal, subscription) => {
		match(signal)({
			Next: (value) => {
				// Let go before settling, so what the Vow wakes sees a free source
				subscription.close();
				close(passing);
				resolve(Settled(Ok(value)));
			},
			Ended: (outcome) => {
				resolve(mapOutcome(outcome, (end) => Err(end)));
			},
		});
	});
	return vow;
}
