/**
 * nun's event graph, read-only: the {@linkcode GraphNode} handle each node
 * hands out, a representation of it, never a way in; the main `Listener`
 * its `listeners()` lists; and {@linkcode snapshot}, the graph around some
 * nodes as plain data. Get a handle with mini's
 * `graphNode(view)` or main's `view.meta.node()`.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { assertEquals } from "@std/assert";
 *
 * const { receiver } = channel<number>({ panics: definePanicRuntime() });
 * receiver.subscribe(() => {});
 * assertEquals(receiver.meta.node().listeners()[0]?.isSubscriber(), true);
 * ```
 *
 * @module
 */

export * from "../listener/main/mod.ts";
export * from "./graph.ts";
