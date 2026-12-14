/**
 * The recorder: `tracing()` hands out a trace's write side, the `tracer`
 * nun reports to, and its read side, the `trace`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { tracing } from "@sekhmet/thoth/recorder";
 *
 * const { trace } = tracing({ panics: definePanicRuntime() });
 * assertEquals(trace.events(), []);
 * ```
 *
 * @module
 */

export {
	type Phase,
	type Recorded,
	type Trace,
	type TraceEvent,
	type TraceRecord,
	type Tracing,
	type TracingOptions,
	tracing,
} from "./recorder.ts";
