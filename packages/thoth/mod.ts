/**
 * `@sekhmet/thoth`: a debug layer for `@sekhmet/nun` (and, later,
 * `@sekhmet/atum`). `tracing()` hands out a trace's two halves: the
 * `tracer`, which a channel and every operator over it report to, and the
 * `trace`, which reads what they did as plain, serializable events.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import { tracing } from "@sekhmet/thoth";
 *
 * const panics = definePanicRuntime();
 * const { tracer, trace } = tracing({ panics });
 * const { sender, receiver } = channel<number>({ panics, tracer });
 * receiver.map((n) => n * 2).subscribe(() => {});
 * const act = trace.mark("act");
 *
 * sender.send(1);
 *
 * const begun = trace.since(act).filter((event) => event.phase === "begin");
 * assertEquals(
 * 	begun.map((event) => event.record.toJSON().kind),
 * 	["Sent", "Delivery", "Sent", "Delivery"],
 * );
 * ```
 *
 * @module
 */

export * from "./src/graph/mod.ts";
// The record constructors live at `@sekhmet/thoth/record`: `End` and `Mark`
// name trace events, and read better beside it.
export {
	type EndRecord,
	type MarkRecord,
	ThothRecord,
	type ThothRecordJson,
	type ThothRecordVariants,
} from "./src/record/main/mod.ts";
export * from "./src/recorder/mod.ts";
