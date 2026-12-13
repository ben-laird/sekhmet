/**
 * nun's trace protocol: the `Tracer` interface a node calls when it was
 * built with one (`channel({ panics, tracer })`), and the ids it is handed
 * back. Types only; `@sekhmet/thoth`'s `tracing()` implements it, and its
 * records are `@sekhmet/nun/trace-record`'s `NunRecord`.
 *
 * @example
 * ```ts
 * import type { EventId, Tracer } from "@sekhmet/nun/trace";
 *
 * const ignore: Tracer = {
 * 	open: () => 0,
 * 	fact: (): EventId => 0,
 * 	span: ({ run }) => run(0),
 * };
 * ```
 *
 * @module
 */

export type {
	EventId,
	Fact,
	Identity,
	Span,
	SubjectId,
	Tracer,
} from "./trace.ts";
