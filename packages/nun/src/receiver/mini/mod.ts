/**
 * Tree-shakable `Receiver`: the read-only view of a node, and every
 * combinator as a free function taking the receiver first (`channel`,
 * `subscribe`, `close`, `values`, `firstWhere`, `map`, `filter`,
 * `distinct`, `failFast`,
 * `merge`, `switchLatest`, `mergeAll`, `debounce`, `batch`, `scan`, `through`,
 * `stamp`, `unwrap`), `audience` (who's
 * listening to a receiver, a sender or an operator's sink) and
 * `closeWhenUnobserved`, and `operator` for
 * writing your own; for method chaining, import `@sekhmet/nun/receiver`
 * instead.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, filter, map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(map(receiver, (n) => n * 10), (n) => n > 10), (signal) => {
 * 	match(signal)({
 * 		Next: (value) => void heard.push(value),
 * 		Ended: () => undefined,
 * 	});
 * });
 *
 * for (const n of [1, 2, 3]) sender.send(n);
 * assertEquals(heard, [20, 30]);
 * ```
 *
 * @module
 */

export * from "./audience.ts";
export * from "./batch.ts";
export * from "./channel.ts";
export * from "./core.ts";
export * from "./debounce.ts";
export * from "./distinct.ts";
export * from "./envelope.ts";
export * from "./fail-fast.ts";
export * from "./first-where.ts";
export * from "./flatten.ts";
export * from "./graph-node.ts";
export * from "./merge.ts";
export * from "./operator.ts";
export * from "./scan.ts";
export * from "./through.ts";
export * from "./transform.ts";
