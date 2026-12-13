/**
 * nun's event graph, read-only, in mini form: the {@linkcode GraphNode}
 * handle mini's `graphNode(view)` hands out, a representation of its node,
 * never a way in; the mini `Listener` its `listeners()` lists; and
 * {@linkcode snapshot}, the graph around some nodes as plain data. For
 * main handles, listing main `Listener`s, import `@sekhmet/nun/graph`.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { isSubscriber } from "@sekhmet/nun/graph/mini";
 * import { channel, graphNode, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * subscribe(receiver, () => {});
 * assertEquals(graphNode(receiver).listeners().map(isSubscriber), [true]);
 * ```
 *
 * @module
 */

export * from "../../listener/mini/mod.ts";
export * from "./graph.ts";
