/**
 * `@sekhmet/nun`: synchronous push streams inside one realm.
 *
 * - **One node, many narrow views.** A kernel node holds its observers and
 *   delivers to them synchronously, in order, through a trampoline. Nobody
 *   holds the node: `channel` hands out a `Sender`, which only sends, and a
 *   `Receiver`, which only receives.
 * - **Signals in-band.** A subscriber hears a `Signal`: `Next(value)`, then
 *   at most one `Ended(outcome)`. The end is an `Outcome`: `Ok(Done())`
 *   (the producer finished), `Ok(Closed({ by }))` (a view severed the
 *   connection) or `Panicked(payload)` (a bug upstream threw).
 * - **Failures are values.** A source that can fail sends `Result`s, and
 *   `failFast` lifts the first `Err` into the end: `Ok(Err(error))`.
 * - **Lifetimes.** Each sender, receiver and subscription is its own
 *   `@sekhmet/lifetime` `Lifetime`, owned by nothing; `close()` is
 *   idempotent, and a subscription's status is queryable at any time.
 * - **Combinators on the receiver**: `map`, `filter`, `distinct`, `scan`,
 *   `firstWhere`, `failFast`, `merge`, `debounce`, `batch`, `through`, and the userland envelope
 *   helpers `stamp` and `unwrap`; write your own with `operator`.
 * - **The event graph, read-only.** A view's `meta.node()` is its node's
 *   `GraphNode` handle: what it reads (`sources()`) and what reads it
 *   (`listeners()`), a representation of the node, never a way in;
 *   `snapshot` walks it into plain data.
 * - **Time passed in.** A `Scheduler` is always an argument: the real one,
 *   or a `VirtualScheduler` whose `run()` plays a timeline synchronously.
 *
 * The root exports classes, functions and types, but no variant
 * constructors, as `@sekhmet/lifetime`'s does: `Ended` is both a
 * `Signal`'s and a `SubscriptionStatus`'s. Import `Next` and `Ended` from
 * `@sekhmet/nun/signal`, `Done` and `Closed` from `@sekhmet/nun/ending`,
 * `Active`, `Ended` and `Unsubscribed` from `@sekhmet/nun/status`,
 * `Joined` and `Left` from `@sekhmet/nun/presence`, and `Operator` and
 * `Subscriber` from `@sekhmet/nun/listener`.
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, VirtualScheduler } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * receiver
 * 	.filter((text) => text.length >= 2)
 * 	.debounce({ delay: 40, scheduler })
 * 	.subscribe((signal) => {
 * 		heard.push(match(signal)({
 * 			Next: (text) => `${text}@${scheduler.now()}`,
 * 			Ended: (outcome) => {
 * 				if (outcome.isPanicked()) return "panicked";
 * 				return match(outcome.unwrap())({
 * 					Done: () => "done",
 * 					Closed: ({ by }) => `closed by ${by}`,
 * 				});
 * 			},
 * 		}));
 * 	});
 *
 * ["r", "re", "rea"].forEach((text, i) => {
 * 	scheduler.schedule({ work: () => void sender.send(text), delay: i * 10 });
 * });
 * scheduler.schedule({ work: () => sender.close(), delay: 100 });
 * scheduler.run();
 * assertEquals(heard, ["rea@60", "closed by sender"]);
 * ```
 *
 * @module
 */

export * from "./src/channel/mod.ts";
export {
	type Closer,
	type Closing,
	Ending,
	type EndingVariants,
} from "./src/ending/main/mod.ts";
export {
	type Direction,
	type GraphNode,
	type GraphSnapshot,
	Listener,
	type ListenerVariants,
	type OperatorListener,
	type SnapshotLink,
	type SnapshotNode,
	type SnapshotOptions,
	snapshot,
} from "./src/graph/main/mod.ts";
export {
	type Headcount,
	Presence,
	type PresenceVariants,
} from "./src/presence/main/mod.ts";
export * from "./src/receiver/main/mod.ts";
export * from "./src/scheduler/mod.ts";
export * from "./src/sender/main/mod.ts";
export { Signal, type SignalVariants } from "./src/signal/main/mod.ts";
export {
	SubscriptionStatus,
	type SubscriptionStatusVariants,
} from "./src/status/main/mod.ts";
export * from "./src/subscription/main/mod.ts";
export * from "./src/trace/mod.ts";
// The record constructors live at `@sekhmet/nun/trace-record`: `Opened`,
// `Sent`, `Delivery` and the rest name trace events, not values a stream
// carries.
export {
	type DeliveryRecord,
	type FinishedRecord,
	type LinkRecord,
	NunRecord,
	type NunRecordJson,
	type NunRecordVariants,
	type OpenedRecord,
	type SentRecord,
	type SignalKind,
} from "./src/trace-record/main/mod.ts";
