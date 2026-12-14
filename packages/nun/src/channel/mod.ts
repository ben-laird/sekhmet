/**
 * `channel`: a new node, handed out as a `Sender` and a main `Receiver`,
 * never as the node.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * receiver.close();
 * assertEquals(sender.send("late").isErr(), true);
 * ```
 *
 * @module
 */

export * from "./channel.ts";
