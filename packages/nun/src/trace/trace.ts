/**
 * nun's trace protocol: the `Tracer` a node calls as it works, when it was
 * built with one, and the ids it is handed back. nun only calls; a tracer
 * (thoth's recorder, or your own) keeps the log.
 *
 * @module
 */

import type { GraphNode as MainGraphNode } from "@/src/graph/main/mod.ts";
import type { GraphNode } from "@/src/graph/mini/graph.ts";
import type { NunRecord } from "@/src/trace-record/mini/core.ts";

/**
 * An event's id: dense from 1 per tracer, in timeline order, so a smaller
 * id happened first.
 */
export type EventId = number;

/**
 * A subject's id (a node, for nun): dense from 1 per tracer, handed out by
 * `open`, and named by every record about the subject.
 */
export type SubjectId = number;

/**
 * An instant event: a record, and what pushed it, where that isn't the
 * span it happened in.
 *
 * @template E The type of the record
 */
export interface Fact<out E> {
	/** What happened. */
	readonly record: E;
	/** The events that pushed it; none for a root. */
	readonly causes?: readonly EventId[];
}

/**
 * Work wrapped in a begin and an end: a record, the work, and what pushed
 * it, where that isn't the span it happened in.
 *
 * @template E The type of the record
 * @template T The type of what the work returns
 */
export interface Span<out E, out T> {
	/** What the work is. */
	readonly record: E;
	/** The work, handed the id of the span's begin. */
	readonly run: (id: EventId) => T;
	/** The events that pushed it; none for a root. */
	readonly causes?: readonly EventId[];
}

/**
 * A graph handle, and the subject id of its node: what a traced node tells
 * its tracer as it builds the handle, so a recorder can name a handle a
 * user holds.
 */
export interface Identity {
	/** The id the tracer gave the node. */
	readonly subject: SubjectId;
	/** The node's handle, of either form: a representation, never a way in. */
	readonly handle: GraphNode | MainGraphNode;
}

/**
 * The write side of a trace: what a node built with one calls as it
 * works. nun builds its records (`NunRecord`) and calls; it never reads a
 * trace, and it hands a tracer plain data and ids alone, never a node, a
 * view, a subscription, an observer or an internal key (a graph handle
 * is a representation, never a way in). So anyone may implement one, and
 * a tracer grants nothing.
 *
 * Contravariant in its record type: a tracer that takes more kinds of
 * record (atum's and nun's, say) is a tracer of nun's. A node calls it
 * synchronously, in program order; it never calls a node back.
 *
 * Pass one to `channel({ panics, tracer })`; operators built over a traced
 * receiver are traced by the same tracer, as they inherit its `panics`.
 *
 * @template E The type of the records it takes
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import type { Tracer } from "@sekhmet/nun/trace";
 * import type { NunRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * // A tracer of your own: it keeps each record's JSON
 * const seen: unknown[] = [];
 * let next = 0;
 * const tracer: Tracer<NunRecord> = {
 * 	open: (describe) => {
 * 		const subject = ++next;
 * 		seen.push(describe(subject).toJSON());
 * 		return subject;
 * 	},
 * 	fact: ({ record }) => {
 * 		seen.push(record.toJSON());
 * 		return ++next;
 * 	},
 * 	span: ({ record, run }) => {
 * 		seen.push(record.toJSON());
 * 		return run(++next);
 * 	},
 * };
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime(), tracer });
 * subscribe(receiver, () => {});
 * sender.send(1);
 * assertEquals(seen, [
 * 	{ kind: "Opened", subject: 1 },
 * 	{ kind: "Sent", node: 1, signal: "Next" },
 * 	{ kind: "Delivery", node: 1, signal: "Next", observers: 1 },
 * ]);
 * ```
 */
export interface Tracer<in E = NunRecord> {
	/**
	 * Registers a subject: the tracer picks its id, and records what
	 * `describe` builds for it.
	 */
	readonly open: (describe: (subject: SubjectId) => E) => SubjectId;
	/** Records an instant event, and returns its id. */
	readonly fact: (fact: Fact<E>) => EventId;
	/**
	 * Records a span's begin, runs its work, and records its end, even when
	 * the work throws; returns what the work returns.
	 */
	readonly span: <T>(span: Span<E, T>) => T;
	/**
	 * Hears each graph handle a traced node builds, of either form, with
	 * the node's subject id; a tracer that names no handles leaves it out.
	 */
	readonly identify?: (identity: Identity) => void;
}
