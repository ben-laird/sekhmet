/**
 * The mini `Sender`: the write-only view of a node. It sends values, ends
 * the stream (`done`) and closes, and can't observe; `send` and `done`
 * hand back mini `Result`s.
 *
 * @example
 * ```ts
 * import { isOk } from "@sekhmet/enum/result/mini";
 * import { channel } from "@sekhmet/nun/receiver/mini";
 * import type { Sender } from "@sekhmet/nun/sender/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender } = channel<string>({ panics: definePanicRuntime() });
 * const narrow: Sender<"a"> = sender;
 * assertEquals(isOk(narrow.send("a")), true);
 * ```
 *
 * @module
 */

export * from "./fan-out.ts";
export * from "./sender.ts";
export * from "./transform.ts";
