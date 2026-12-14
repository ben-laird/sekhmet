/**
 * Flattening a stream of streams: `switchLatest` and `mergeAll`, each a
 * policy for which inner receivers of a `Receiver<Receiver<T, Q>, R>` are
 * heard now.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { isPanicked, type Outcome } from "@sekhmet/panic/outcome/mini";
import type { Feed } from "@/src/kernel/nun.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import type { Receiver } from "./core.ts";
import { isErrEnd } from "./failure.ts";
import { type Following, follow, following, operate } from "./operate.ts";
import type { OperatorSink } from "./operator.ts";

/** One inner receiver a flatten follows, and its subscription once it has one. */
interface Inner<Q> {
	subscription: Subscription<Q> | undefined;
}

/**
 * Whether an end ends a flatten at once, as an arm's does a merge: a
 * `Panicked`, or an `Err` end (`failFast`'s `Ok(Err(error))`).
 */
function fails(outcome: Outcome<unknown>): boolean {
	return isPanicked(outcome) || isErrEnd(outcome);
}

/**
 * Subscribes the flatten to an inner receiver, recorded in `followed`
 * before it subscribes, so an end the inner replays at once is heard as
 * its own: its values go to the sink, and its end to `ended`. A
 * subscription made while the output stopped (an inner that replayed a
 * failed end) is closed at once.
 */
function followInner<T, Q>({
	inner,
	followed,
	sink,
	into,
	ended,
	stopped,
}: {
	readonly inner: Receiver<T, Q>;
	readonly followed: Inner<Q>;
	readonly sink: OperatorSink<T, never>;
	readonly into: Feed;
	readonly ended: (outcome: Outcome<Q>) => void;
	readonly stopped: () => boolean;
}): void {
	const subscription = follow({
		source: inner,
		into,
		observer: (signal) => {
			match(signal)({ Next: sink.send, Ended: ended });
		},
	});
	if (stopped()) {
		subscription.close();
	} else {
		followed.subscription = subscription;
	}
}

/**
 * Flattens a stream of receivers by following only the newest: each inner
 * receiver `self` sends replaces the one before it, whose values stop
 * passing at once. A reconnecting feed is a channel of connections plus
 * `switchLatest`; so is autocomplete, where a new query drops the old
 * one's results. Its value type is the inner receivers', and its end type
 * the union of `self`'s and theirs.
 *
 * - **Its end.** An inner's clean end (`Ok(Done())`, `Ok(Closed({ by }))`)
 *   retires it, and the switch waits for the next one. `self`'s clean end
 *   ends the switch once the inner it follows has ended too, with that
 *   inner's end as is; with no inner left, with `self`'s own.
 * - **Failures**, as an arm's do a merge: an `Err` end (`failFast`'s
 *   `Ok(Err(error))`) or a `Panicked`, from `self` or the inner it
 *   follows, ends the switch at once, passed on unchanged, so a panic
 *   comes out a panic and never a close.
 * - **The inner it drops is unsubscribed from, not closed:** nothing owns
 *   a receiver it is handed. It stops counting as one of the dropped
 *   inner's observers, so an inner viewed through `closeWhenUnobserved`
 *   closes once the switch was its last observer. Its end, if it comes
 *   later, isn't heard.
 *
 * It is one observer of `self` and of the inner it follows. Closing the
 * switch, or its end, stops it hearing both; neither is closed. It runs
 * under `self`'s panic runtime.
 *
 * @template T The type of the inner receivers' values
 * @template Q The type of the inner receivers' end
 * @template R The type of `self`'s end
 * @param self A receiver of receivers
 * @returns A receiver of the newest inner receiver's values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import {
 * 	channel,
 * 	type Receiver,
 * 	subscribe,
 * 	switchLatest,
 * } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const connections = channel<Receiver<string>>({ panics });
 * const first = channel<string>({ panics });
 * const second = channel<string>({ panics });
 * const heard: string[] = [];
 * subscribe(switchLatest(connections.receiver), (signal) => {
 * 	match(signal)({ Next: (line) => void heard.push(line), Ended: () => {} });
 * });
 *
 * connections.sender.send(first.receiver);
 * first.sender.send("hello");
 * connections.sender.send(second.receiver);
 * first.sender.send("stale");
 * second.sender.send("again");
 * assertEquals(heard, ["hello", "again"]);
 * ```
 */
export function switchLatest<T, Q, R>(
	self: Receiver<Receiver<T, Q>, R>,
): Receiver<T, R | Q> {
	return operate<Receiver<T, Q>, R, T, R | Q, Following<T, R | Q>>({
		source: self,
		label: "switchLatest",
		carry: (end) => end,
		sinkOf: following,
		start: ({ sink, into }) => {
			let current: Inner<Q> | undefined;
			let outerEnded = false;
			let released = false;
			const drop = (): void => {
				current?.subscription?.close();
				current = undefined;
			};
			return {
				observer: (signal) => {
					match(signal)({
						Next: (inner) => {
							drop();
							const followed: Inner<Q> = { subscription: undefined };
							current = followed;
							followInner({
								inner,
								followed,
								sink,
								into,
								stopped: () => released,
								ended: (outcome) => {
									if (current !== followed) return;
									current = undefined;
									if (fails(outcome) || outerEnded) {
										sink.forward(outcome);
									}
								},
							});
						},
						Ended: (outcome) => {
							if (fails(outcome) || current === undefined) {
								sink.forward(outcome);
								return;
							}
							outerEnded = true;
						},
					});
				},
				release: () => {
					released = true;
					drop();
				},
			};
		},
	});
}

/**
 * Flattens a stream of receivers by following every one: each inner
 * receiver `self` sends is merged in as it arrives, and their values
 * interleave in arrival order. Per-connection logs into one feed is a
 * channel of connections plus `mergeAll`. It is `merge` over a set of
 * arms that grows, and ends as a merge does. Its value type is the inner
 * receivers', and its end type the union of `self`'s and theirs.
 *
 * - **Its end.** An inner's clean end (`Ok(Done())`, `Ok(Closed({ by }))`)
 *   retires it. `self`'s clean end stops new arms; the flatten ends once
 *   every inner it follows has ended too, with the last one's end as is;
 *   with none left, with `self`'s own.
 * - **Failures**, as merge's default `onErr: "stop"`: an `Err` end
 *   (`failFast`'s `Ok(Err(error))`) or a `Panicked`, from `self` or any
 *   inner, ends it at once, passed on unchanged, so a panic comes out a
 *   panic and never a close, and it stops hearing the rest.
 *
 * It is one observer of `self` and of each inner it follows. Closing it,
 * or its end, stops it hearing all of them; none is closed: nothing owns
 * a receiver it is handed. It runs under `self`'s panic runtime.
 *
 * @template T The type of the inner receivers' values
 * @template Q The type of the inner receivers' end
 * @template R The type of `self`'s end
 * @param self A receiver of receivers
 * @returns A receiver of every inner receiver's values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { match } from "@sekhmet/enum/core/mini";
 * import {
 * 	channel,
 * 	mergeAll,
 * 	type Receiver,
 * 	subscribe,
 * } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const connections = channel<Receiver<string>>({ panics });
 * const alice = channel<string>({ panics });
 * const bob = channel<string>({ panics });
 * const heard: string[] = [];
 * subscribe(mergeAll(connections.receiver), (signal) => {
 * 	match(signal)({ Next: (line) => void heard.push(line), Ended: () => {} });
 * });
 *
 * connections.sender.send(alice.receiver);
 * connections.sender.send(bob.receiver);
 * alice.sender.send("alice: hi");
 * bob.sender.send("bob: hey");
 * assertEquals(heard, ["alice: hi", "bob: hey"]);
 * ```
 */
export function mergeAll<T, Q, R>(
	self: Receiver<Receiver<T, Q>, R>,
): Receiver<T, R | Q> {
	return operate<Receiver<T, Q>, R, T, R | Q, Following<T, R | Q>>({
		source: self,
		label: "mergeAll",
		carry: (end) => end,
		sinkOf: following,
		start: ({ sink, into }) => {
			const live = new Set<Inner<Q>>();
			let outerEnded = false;
			let released = false;
			return {
				observer: (signal) => {
					match(signal)({
						Next: (inner) => {
							const followed: Inner<Q> = { subscription: undefined };
							live.add(followed);
							followInner({
								inner,
								followed,
								sink,
								into,
								stopped: () => released,
								ended: (outcome) => {
									live.delete(followed);
									if (fails(outcome) || (outerEnded && live.size === 0)) {
										sink.forward(outcome);
									}
								},
							});
						},
						Ended: (outcome) => {
							if (fails(outcome) || live.size === 0) {
								sink.forward(outcome);
								return;
							}
							outerEnded = true;
						},
					});
				},
				release: () => {
					released = true;
					const inners = [...live];
					live.clear();
					for (const followed of inners) {
						followed.subscription?.close();
					}
				},
			};
		},
	});
}
