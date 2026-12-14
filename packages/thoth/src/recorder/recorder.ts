/**
 * The recorder: `tracing()` hands out a trace's two halves, the `tracer`
 * nun reports to and the `trace` you read.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import type { Scheduler } from "@sekhmet/nun/scheduler";
import type {
	Begin,
	EventId,
	Identity,
	SpanEnd,
	SubjectId,
	Tracer,
} from "@sekhmet/nun/trace";
import { NunRecord } from "@sekhmet/nun/trace-record";
import type * as nunMini from "@sekhmet/nun/trace-record/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { describeThrown } from "@sekhmet/panic/mini/describe";
import { getStructParams } from "@sekhmet/primordials/struct";
import { End, Mark, type ThothRecord } from "@/src/record/main/mod.ts";

/**
 * Where an event sits in time: an `"instant"`, or the `"begin"` or `"end"`
 * of a span, whose work happened between the two.
 */
export type Phase = "instant" | "begin" | "end";

/** What a trace event records: nun's records, and the recorder's own. */
export type TraceRecord = NunRecord | ThothRecord;

/** The records a recorder's tracer takes from the packages it traces. */
export type Recorded = nunMini.NunRecord;

/**
 * One event in a trace: its envelope (its id, its phase, the span it
 * happened in and what pushed it) around a record of what happened. It is
 * frozen plain data around an enum that serializes through `toJSON`, so a
 * trace survives `JSON.stringify` and a round trip, and nothing reachable
 * from it is a node, a view or a subscription. The record is frozen all
 * the way down, so nothing reachable from an event can be changed.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { tracing } from "@sekhmet/thoth";
 *
 * const { trace } = tracing({ panics: definePanicRuntime() });
 * trace.mark("act");
 *
 * assertEquals(JSON.parse(JSON.stringify(trace.events())), [
 * 	{ id: 1, phase: "instant", causes: [], record: { kind: "Mark", label: "act" } },
 * ]);
 * ```
 */
export interface TraceEvent {
	/** Its id: dense from 1, in timeline order. */
	readonly id: EventId;
	/** An instant, or a span's begin or end. */
	readonly phase: Phase;
	/** The begin of the innermost span it happened in, if any. */
	readonly parent?: EventId;
	/**
	 * What pushed it, where that isn't the span it happened in: a delivery
	 * names the send that queued it. Empty for a root.
	 */
	readonly causes: readonly EventId[];
	/** What happened. */
	readonly record: TraceRecord;
}

/**
 * The read side of a trace: the events recorded so far, and marks to slice
 * them on. It can't record what the traced code did; only its tracer can.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { tracing } from "@sekhmet/thoth";
 *
 * const { trace } = tracing({ panics: definePanicRuntime() });
 * const act = trace.mark("act");
 *
 * assertEquals(trace.since(act), []);
 * ```
 */
export interface Trace {
	/** The events recorded so far, in order, as a new array each call. */
	readonly events: () => readonly TraceEvent[];
	/** Records a `Mark` with `label`, and returns its id. */
	readonly mark: (label: string) => EventId;
	/** The events recorded after the one with id `mark`, in order. */
	readonly since: (mark: EventId) => readonly TraceEvent[];
	/**
	 * A new receiver of the trace's events, in order, delivered once this
	 * recorder is quiet: no span of a node it traces is open. It hears what
	 * is delivered after its first `subscribe`, not after this call: a
	 * channel keeps nothing for a subscriber still to come. So one made
	 * inside a delivery of a traced node can hear `end` records whose
	 * `begin` it never heard.
	 *
	 * By default the drain runs at that moment, so a consumer never
	 * runs inside a delivery or a send of this recorder's nodes, but it can
	 * run inside an untraced node's delivery, or one traced by another
	 * recorder, that sent into a traced node; and with one recorder it runs
	 * inside `sender.send`, after the send's own deliveries have finished,
	 * before `send` returns. Given a `scheduler`, the drain waits for its
	 * next task instead, so a consumer never runs inside any delivery. A
	 * consumer that throws is reported and detached alone.
	 *
	 * Once every subscription to it has ended (unsubscribed, or detached
	 * for throwing), the receiver closes and the recorder stops feeding it,
	 * so a later `subscribe` hears only its end: call `trace.receiver()`
	 * again. One never subscribed is fed until it is closed.
	 */
	readonly receiver: () => Receiver<TraceEvent>;
	/**
	 * The subject id of the node a nun graph handle (`meta.node()`, or
	 * mini's `graphNode(view)`) represents, if this recorder traces it.
	 */
	readonly idOf: (handle: Identity["handle"]) => Option<SubjectId>;
}

/**
 * What `tracing` hands out: a trace's two halves.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { tracing, type Tracing } from "@sekhmet/thoth";
 *
 * const { tracer, trace }: Tracing = tracing({ panics: definePanicRuntime() });
 * ```
 */
export interface Tracing {
	/** The write side, for `channel({ panics, tracer })`. */
	readonly tracer: Tracer<Recorded>;
	/** The read side, for tests and tools. */
	readonly trace: Trace;
}

/** What `tracing` takes. */
export interface TracingOptions {
	/**
	 * The panic runtime the trace's consumers (`trace.receiver()`) run
	 * under, so one that throws is reported and detached.
	 */
	readonly panics: PanicBoundary;
	/**
	 * How many events to keep, dropping the oldest past it; every event,
	 * if left out. A whole number of at least 1.
	 */
	readonly keep?: number;
	/**
	 * Where the consumers' drain runs: a task on it, scheduled once the
	 * recorder is quiet, so a consumer never runs inside any delivery (a
	 * devtools panel rendering into the app's own realm, say). Left out,
	 * the drain runs at once, as soon as the recorder is quiet.
	 */
	readonly scheduler?: Scheduler;
}

/** The facts of a `thoth/InvalidKeep` issue: the `keep` that was given. */
interface InvalidKeepInfo {
	readonly keep: number;
}

/**
 * The facts of a `thoth/NotInnermostSpan` issue: the span an `end` named,
 * and the innermost one open, if any.
 */
interface NotInnermostSpanInfo {
	readonly of: EventId;
	readonly innermost: EventId | undefined;
}

/**
 * Makes a recorder and hands out its two halves: a `tracer`, which nun
 * reports to (`channel({ panics, tracer })`), and a `trace`, which reads
 * what it recorded. Recording is synchronous and in program order; each
 * event's `parent` is the innermost span open as it was recorded, and its
 * ids, events' and subjects' alike, are dense from 1. Consumers hear the
 * events once the recorder is quiet (no span of its nodes open): at once
 * by default, or in a task on `scheduler`, if given (see
 * `Trace.receiver`).
 *
 * The recorder holds everything in the value it returns: no module-level
 * state, so two recorders never share a log.
 *
 * @param options The panic runtime, how many events to keep, and the
 *   scheduler the consumers' drain runs on, if any
 * @returns The tracer and the trace
 * @throws {Panic} `thoth/InvalidKeep` when `keep` is not a whole number of
 *   at least 1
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
 * receiver.subscribe(() => {});
 * const act = trace.mark("act");
 *
 * sender.send(1);
 *
 * const begun = trace.since(act).filter((event) => event.phase === "begin");
 * assertEquals(begun.map((event) => event.record.toJSON().kind), ["Sent", "Delivery"]);
 * ```
 */
export function tracing(options: TracingOptions): Tracing {
	const { keep, scheduler } = options;
	if (keep !== undefined && !(Number.isInteger(keep) && keep >= 1)) {
		raiseToPanic(
			issue<InvalidKeepInfo>({
				value: { keep },
				code: "thoth/InvalidKeep",
				message: "A trace keeps a whole number of events, at least 1.",
			}),
			{ message: `keep was ${describeThrown(keep)}` },
		);
	}
	// With `keep`, a ring: once full, `oldest` is where the next event goes
	const log: TraceEvent[] = [];
	let oldest = 0;
	const stack: EventId[] = [];
	const outlets: Sender<TraceEvent>[] = [];
	const pending: TraceEvent[] = [];
	const identities = new WeakMap<Identity["handle"], SubjectId>();
	let draining = false;
	let scheduled = false;
	let nextEvent = 1;
	let nextSubject = 1;

	// Stops feeding an outlet, once; the drain may still hold it in its copy
	const drop = (outlet: Sender<TraceEvent>): void => {
		const at = outlets.indexOf(outlet);
		if (at === -1) return;
		outlets.splice(at, 1);
		outlet.close();
	};

	// Trampolined: events a consumer causes queue behind the batch it hears
	const drain = (): void => {
		if (draining) return;
		draining = true;
		try {
			for (
				let event = pending.shift();
				event !== undefined;
				event = pending.shift()
			) {
				for (const outlet of [...outlets]) {
					if (outlet.send(event).isErr()) drop(outlet);
				}
			}
		} finally {
			draining = false;
		}
	};

	// Runs the drain now, or in a task on the scheduler; a task that finds
	// a span open leaves the events for the next quiet moment's task
	const flush = (): void => {
		if (scheduler === undefined) {
			drain();
			return;
		}
		if (scheduled) return;
		scheduled = true;
		scheduler.schedule({
			delay: 0,
			work: () => {
				scheduled = false;
				if (stack.length === 0) drain();
			},
		});
	};

	const record = ({
		phase,
		record,
		causes,
	}: {
		readonly phase: Phase;
		readonly record: TraceRecord;
		readonly causes: readonly EventId[];
	}): EventId => {
		const id = nextEvent++;
		const event = eventOf({ id, phase, parent: stack.at(-1), causes, record });
		if (keep === undefined || log.length < keep) {
			log.push(event);
		} else {
			log[oldest] = event;
			oldest = (oldest + 1) % keep;
		}
		if (outlets.length > 0) {
			pending.push(event);
			// Quiet: no span open, and this event opens none
			if (phase !== "begin" && stack.length === 0) flush();
		}
		return id;
	};

	const tracer: Tracer<Recorded> = Object.freeze({
		open: (describe: (subject: SubjectId) => Recorded): SubjectId => {
			const subject = nextSubject++;
			record({
				phase: "instant",
				record: NunRecord.fromMini(describe(subject)),
				causes: [],
			});
			return subject;
		},
		fact: ({
			record: fact,
			causes = [],
		}: {
			readonly record: Recorded;
			readonly causes?: readonly EventId[];
		}): EventId => {
			return record({
				phase: "instant",
				record: NunRecord.fromMini(fact),
				causes,
			});
		},
		begin: ({ record: begun, causes = [] }: Begin<Recorded>): EventId => {
			const id = record({
				phase: "begin",
				record: NunRecord.fromMini(begun),
				causes,
			});
			stack.push(id);
			return id;
		},
		end: ({ of, aborted }: SpanEnd): void => {
			const innermost = stack.at(-1);
			if (innermost !== of) {
				raiseToPanic(
					issue<NotInnermostSpanInfo>({
						value: { of, innermost },
						code: "thoth/NotInnermostSpan",
						message: "A span ends only while it is the innermost one open.",
					}),
					{
						message: `ended span ${describeThrown(of)}, innermost open ${describeThrown(innermost)}`,
					},
				);
			}
			stack.pop();
			record({ phase: "end", record: End({ of, aborted }), causes: [] });
		},
		identify: ({ subject, handle }: Identity): void => {
			identities.set(handle, subject);
		},
	});

	// The kept events, oldest first, as a new array
	const events = (): TraceEvent[] => {
		return [...log.slice(oldest), ...log.slice(0, oldest)];
	};

	const trace: Trace = Object.freeze({
		events,
		mark: (label: string) => {
			return record({ phase: "instant", record: Mark({ label }), causes: [] });
		},
		since: (mark: EventId) => events().filter((event) => event.id > mark),
		receiver: () => {
			const { sender, receiver } = channel<TraceEvent>({
				panics: options.panics,
			});
			// Closes once its last subscription ends, or when its holder closes it
			const consumer = receiver.closeWhenUnobserved();
			outlets.push(sender);
			consumer.lifetime().defer(() => drop(sender));
			return consumer;
		},
		idOf: (handle: Identity["handle"]) => {
			const subject = identities.get(handle);
			return subject === undefined ? None() : Some(subject);
		},
	});

	return { tracer, trace };
}

/**
 * A frozen event, its optional `parent` left out when there is none. Its
 * record is frozen all the way down too (the record, its params, its
 * variant tuple and its payload), so nothing reachable from an event can
 * be changed, `getStructParams` included: an inspection output has no
 * break-glass (T3).
 */
function eventOf({
	id,
	phase,
	parent,
	causes,
	record,
}: {
	readonly id: EventId;
	readonly phase: Phase;
	readonly parent: EventId | undefined;
	readonly causes: readonly EventId[];
	readonly record: TraceRecord;
}): TraceEvent {
	freezeDeeply(getStructParams<unknown>(record));
	Object.freeze(record);
	const frozen = Object.freeze([...causes]);
	if (parent === undefined) {
		return Object.freeze({ id, phase, causes: frozen, record });
	}
	return Object.freeze({ id, phase, parent, causes: frozen, record });
}

/** Freezes plain data all the way down: the object, then each field. */
function freezeDeeply(value: unknown): void {
	if (typeof value !== "object" || value === null || Object.isFrozen(value)) {
		return;
	}
	Object.freeze(value);
	for (const field of Object.values(value)) {
		freezeDeeply(field);
	}
}
