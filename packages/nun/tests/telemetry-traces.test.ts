/**
 * A telemetry library's tracing half, built on one channel of finished
 * spans. A `Tracer` starts spans: each carries its trace id, its own id,
 * its parent's, a name, attributes and events, and its start and end times,
 * read from an injected clock, so a `VirtualScheduler` makes every
 * timestamp exact. A child span joins its parent's trace; a span with no
 * parent starts a new one. Ending a span sends it, finished, down the
 * stream, and a span ended twice, or after the tracer has shut down, is
 * refused with a reason the caller can read.
 *
 * A scoped span is a `Lifetime`, a child of the tracer's: the work runs
 * under the panic runtime's boundary, and its `Outcome` ends the scope,
 * which ends the span, with an error status when the work panicked.
 * Shutting the tracer down ends every open scope first, since they were
 * adopted after the stream's sender, so their spans reach the exporters
 * before the stream closes.
 *
 * Sampling is a view of the stream. Head sampling is a `filter` that
 * decides from the trace id alone, so every span of a trace gets the same
 * answer. Tail sampling is an `operator` that buffers each trace until its
 * root ends and keeps it only if a span errored or the root ran too long;
 * a trace whose root never ends is flushed after a timeout, and whatever is
 * buffered when the stream ends is flushed before the end.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `Sender`, `filter`, `operator` and
 * `VirtualScheduler`, with `@sekhmet/lifetime`'s `Lifetime` (`child`,
 * `defer`, `adopt`, `end`), `@sekhmet/panic`'s `catchUnwind` and `Outcome`,
 * and `@sekhmet/enum`'s `Result`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import {
	type Cancel,
	channel,
	operator,
	type Receiver,
	type Scheduler,
	VirtualScheduler,
} from "@sekhmet/nun";
import {
	definePanicRuntime,
	describeThrown,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import type { Vow } from "@sekhmet/vow";
import { assert, assertEquals } from "@std/assert";

/** A span's or an event's key-value context. */
type Attributes = Readonly<Record<string, string | number | boolean>>;

/** What a child needs from its parent: which trace, and which span. */
interface SpanContext {
	readonly traceId: string;
	readonly spanId: string;
}

/** Something that happened during a span, at a time. */
interface SpanEvent {
	readonly time: number;
	readonly name: string;
	readonly attributes: Attributes;
}

/** How a span finished. */
type SpanStatus =
	| { readonly code: "ok" }
	| { readonly code: "error"; readonly message: string };
// {}

/** A span once it has ended, as every exporter sees it. */
interface FinishedSpan {
	readonly traceId: string;
	readonly spanId: string;
	readonly parentId: string | undefined;
	readonly name: string;
	readonly attributes: Attributes;
	readonly events: readonly SpanEvent[];
	readonly start: number;
	readonly end: number;
	readonly status: SpanStatus;
}

/** Why the tracer refused to end or annotate a span. */
type Refusal =
	| { readonly kind: "AlreadyEnded"; readonly spanId: string }
	| { readonly kind: "TracerShutDown" };
// {}

/** A span still running: annotate it, then end it once. */
interface Span {
	readonly context: SpanContext;
	/** Records an event at the clock's time; `Err` once the span has ended. */
	readonly annotate: (event: {
		readonly name: string;
		readonly attributes?: Attributes;
	}) => Result<void, Refusal>;
	/** Ends the span and sends it; `Err` says why it was refused. */
	readonly end: (status?: SpanStatus) => Result<void, Refusal>;
}

/** Why a scoped span's lifetime ended: its work settled, or the tracer went. */
type ScopeEnd =
	| { readonly kind: "Settled"; readonly outcome: Outcome<unknown> }
	| { readonly kind: "TracerShutDown" };
// {}

/** What starts a span: its name, attributes, and the parent it joins. */
interface SpanOptions {
	readonly name: string;
	readonly parent?: SpanContext;
	readonly attributes?: Attributes;
}

/** What an app holds: a way to start spans, and their finished stream. */
interface Tracer {
	/** Every finished span, in the order they ended. */
	readonly spans: Receiver<FinishedSpan>;
	/** Starts a span that the caller ends. */
	readonly startSpan: (options: SpanOptions) => Span;
	/**
	 * Runs `work` in a span whose scope is a child of the tracer's
	 * lifetime: the work's `Outcome` ends the scope, and the scope's end
	 * ends the span.
	 */
	readonly inSpan: <T>(
		options: SpanOptions & {
			readonly work: (span: Span) => T | PromiseLike<T>;
		},
	) => Vow<Outcome<T>>;
	/** Ends every open scope, then closes the stream. */
	readonly shutdown: () => Promise<void>;
}

/** The status a span gets when the tracer shuts down around it. */
const SHUTDOWN_STATUS: SpanStatus = {
	code: "error",
	message: "tracer shut down",
};

/** A trace's id generator that counts: `t1`, `t2`, and so on. */
function counter(prefix: string): () => string {
	let next = 0;
	return () => {
		next += 1;
		return `${prefix}${next}`;
	};
}

/** The status a scope's end gives its span. */
function statusOf(end: ScopeEnd): SpanStatus {
	if (end.kind === "TracerShutDown") return SHUTDOWN_STATUS;
	if (end.outcome.isOk()) return { code: "ok" };
	const payload = end.outcome.unwrapPanicked();
	const thrown = payload instanceof Panic ? payload.cause : payload;
	return { code: "error", message: describeThrown(thrown) };
}

/**
 * A tracer over its own stream of finished spans, reading time from
 * `clock` and ids from counters. Its lifetime adopts the stream's sender
 * first, so every scope adopted later ends before the sender closes.
 */
function createTracer({
	panics,
	clock,
}: {
	readonly panics: PanicRuntime;
	readonly clock: Pick<Scheduler, "now">;
}): Tracer {
	const finished = channel<FinishedSpan>({ panics });
	const lifetime = new Lifetime<undefined, "shutdown">({
		value: undefined,
		panics,
	});
	lifetime.adopt({
		child: finished.sender.lifetime(),
		fromParent: () => undefined,
	});
	const traceIds = counter("t");
	const spanIds = counter("s");

	const startSpan = ({ name, parent, attributes = {} }: SpanOptions): Span => {
		const context = {
			traceId: parent?.traceId ?? traceIds(),
			spanId: spanIds(),
		};
		const start = clock.now();
		const events: SpanEvent[] = [];
		let ended = false;
		return {
			context,
			annotate: ({ name: event, attributes: details = {} }) => {
				if (ended) {
					return Err({ kind: "AlreadyEnded", spanId: context.spanId });
				}
				events.push({ time: clock.now(), name: event, attributes: details });
				return Ok(undefined);
			},
			end: (status = { code: "ok" }) => {
				if (ended) {
					return Err({ kind: "AlreadyEnded", spanId: context.spanId });
				}
				const sent = finished.sender.send({
					...context,
					parentId: parent?.spanId,
					name,
					attributes,
					events,
					start,
					end: clock.now(),
					status,
				});
				if (sent.isErr()) return Err({ kind: "TracerShutDown" });
				ended = true;
				return Ok(undefined);
			},
		};
	};

	return {
		spans: finished.receiver,
		startSpan,
		inSpan: ({ work, ...options }) => {
			const span = startSpan(options);
			const scope = lifetime.child<Span, ScopeEnd>({
				value: span,
				fromParent: () => ({ kind: "TracerShutDown" }),
			});
			scope.defer((end) => void span.end(statusOf(end)));
			return panics
				.catchUnwind(() => work(span))
				.map((outcome) => {
					scope.end({ kind: "Settled", outcome });
					return outcome;
				});
		},
		shutdown: async () => {
			await lifetime.end("shutdown").wait();
		},
	};
}

/** Every finished span a stream delivers, and whether it has ended. */
function collect(source: Receiver<FinishedSpan>): {
	readonly spans: FinishedSpan[];
	readonly heard: string[];
} {
	const spans: FinishedSpan[] = [];
	const heard: string[] = [];
	source.subscribe((signal) => {
		core.match(signal)({
			Next: (span) => {
				spans.push(span);
				heard.push(span.name);
			},
			Ended: () => void heard.push("end"),
		});
	});
	return { spans, heard };
}

/** A span's one-line view: its name, trace and parent. */
function lineage({ name, traceId, parentId }: FinishedSpan): string {
	return `${name} ${traceId} <- ${parentId ?? "root"}`;
}

/** A panic runtime whose hook keeps what it reports instead of printing. */
function quietPanics(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const reported: unknown[] = [];
	const panics = definePanicRuntime();
	panics.setHook(({ payload }) => void reported.push(payload));
	return { panics, reported };
}

/** A promise that settles when the scheduler's clock reaches `delay` on. */
function sleep({
	scheduler,
	delay,
}: {
	readonly scheduler: Scheduler;
	readonly delay: number;
}): Promise<void> {
	return new Promise((resolve) => {
		scheduler.schedule({ work: resolve, delay });
	});
}

/**
 * Whether a trace is in a sample of about `ratio` of all traces, decided
 * from its id alone (FNV-1a), so every span of the trace agrees.
 */
function traceIdRatio(ratio: number): (span: FinishedSpan) => boolean {
	return ({ traceId }) => {
		let hash = 0x811c9dc5;
		for (const char of traceId) {
			hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
		}
		return (hash % 1000) / 1000 < ratio;
	};
}

/**
 * Buffers each trace until its root ends, then keeps it only if a span
 * errored or the root took longer than `slowerThan`. Spans of a trace
 * already decided follow the decision. A trace whose root hasn't ended
 * `orphanAfter` ms after its first span is flushed as it is, and so is
 * every buffered trace when the stream ends, before the end.
 */
function tailSample<R>({
	slowerThan,
	orphanAfter,
	scheduler,
}: {
	readonly slowerThan: number;
	readonly orphanAfter: number;
	readonly scheduler: Scheduler;
}): (source: Receiver<FinishedSpan, R>) => Receiver<FinishedSpan, R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				const buffered = new Map<
					string,
					{ readonly spans: FinishedSpan[]; readonly timeout: Cancel }
				>();
				const decided = new Map<string, boolean>();
				const decide = ({
					traceId,
					keep,
				}: {
					readonly traceId: string;
					readonly keep: boolean;
				}) => {
					const trace = buffered.get(traceId);
					if (trace === undefined) return;
					buffered.delete(traceId);
					trace.timeout();
					decided.set(traceId, keep);
					if (keep) trace.spans.forEach((span) => void sink.send(span));
				};
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (span) => {
								const verdict = decided.get(span.traceId);
								if (verdict !== undefined) {
									if (verdict) sink.send(span);
									return;
								}
								const { traceId } = span;
								const trace = buffered.get(traceId) ?? {
									spans: [],
									timeout: scheduler.schedule({
										work: () => decide({ traceId, keep: true }),
										delay: orphanAfter,
									}),
								};
								buffered.set(traceId, trace);
								trace.spans.push(span);
								if (span.parentId !== undefined) return;
								const keep = trace.spans.some(({ status }) => {
									return status.code === "error";
								});
								decide({
									traceId,
									keep: keep || span.end - span.start > slowerThan,
								});
							},
							Ended: (end) => {
								for (const traceId of [...buffered.keys()]) {
									decide({ traceId, keep: true });
								}
								sink.forward(end);
							},
						});
					},
					release: () => {
						buffered.forEach(({ timeout }) => void timeout());
					},
				};
			},
		});
	};
}

/** A tracer on a virtual clock, with a quiet panic runtime. */
function virtualTracer(): {
	readonly tracer: Tracer;
	readonly scheduler: VirtualScheduler;
	readonly reported: unknown[];
} {
	const scheduler = new VirtualScheduler();
	const { panics, reported } = quietPanics();
	return {
		tracer: createTracer({ panics, clock: scheduler }),
		scheduler,
		reported,
	};
}

/** When a span starts, in ms. */
const STARTED_AT = 5;

/** When that span ends, in ms. */
const ENDED_AT = 25;

/** When the checkout span's first event happens, in ms. */
const CART_LOADED_AT = 10;

/** When the checkout span's second event happens, in ms. */
const CARD_DECLINED_AT = 30;

/** What the scoped load work returns. */
const ROWS = 42;

/** How long the async fetch waits on the clock, in ms. */
const FETCH_MS = 30;

/** When the orphan test shuts its tracer down: past one timeout, not two. */
const SHUTDOWN_AT = 1200;

/** The share of traces head sampling keeps. */
const HALF = 0.5;

/** How long a root may run before tail sampling keeps its trace, in ms. */
const SLOW_MS = 100;

/** How long tail sampling waits for a root before flushing its trace, in ms. */
const ORPHAN_MS = 1000;

Deno.test("a span carries its ids, name, attributes and the clock's start and end", () => {
	// Given: a tracer on a virtual clock, and an exporter keeping every span
	const { tracer, scheduler } = virtualTracer();
	const exporter = collect(tracer.spans);

	// When: a request span starts at 5ms and ends at 25ms
	scheduler.schedule({
		work: () => {
			const span = tracer.startSpan({
				name: "GET /users",
				attributes: { "http.method": "GET" },
			});
			scheduler.schedule({ work: () => void span.end(), delay: 20 });
		},
		delay: STARTED_AT,
	});
	scheduler.run();

	// Then: the exporter heard one finished span with everything it carried
	assertEquals(
		exporter.spans,
		[
			{
				traceId: "t1",
				spanId: "s1",
				parentId: undefined,
				name: "GET /users",
				attributes: { "http.method": "GET" },
				events: [],
				start: STARTED_AT,
				end: ENDED_AT,
				status: { code: "ok" },
			},
		],
		"the finished span should carry its ids, attributes and times",
	);
});

Deno.test("a child span joins its parent's trace; a span with no parent starts a new one", () => {
	// Given: a tracer and an exporter
	const { tracer } = virtualTracer();
	const exporter = collect(tracer.spans);

	// When: a request starts a query and a render under it, then a
	// background job starts on its own
	const request = tracer.startSpan({ name: "request" });
	const query = tracer.startSpan({ name: "query", parent: request.context });
	const row = tracer.startSpan({ name: "decode", parent: query.context });
	row.end();
	query.end();
	tracer.startSpan({ name: "render", parent: request.context }).end();
	request.end();
	tracer.startSpan({ name: "job" }).end();

	// Then: every span under the request is in its trace, linked to its
	// parent, and the job has a trace of its own
	assertEquals(
		exporter.spans.map(lineage),
		[
			"decode t1 <- s2",
			"query t1 <- s1",
			"render t1 <- s1",
			"request t1 <- root",
			"job t2 <- root",
		],
		"children should inherit the trace and name their parent",
	);
});

Deno.test("a span's events keep their order and the clock's time", () => {
	// Given: a checkout span started at 0ms
	const { tracer, scheduler } = virtualTracer();
	const exporter = collect(tracer.spans);
	const checkout = tracer.startSpan({ name: "checkout" });

	// When: it is annotated at 10ms and 30ms, ended at 40ms, then annotated
	// once more
	scheduler.schedule({
		work: () => void checkout.annotate({ name: "cart loaded" }),
		delay: CART_LOADED_AT,
	});
	scheduler.schedule({
		work: () => {
			checkout.annotate({ name: "card declined", attributes: { retry: 1 } });
		},
		delay: CARD_DECLINED_AT,
	});
	scheduler.schedule({ work: () => void checkout.end(), delay: 40 });
	scheduler.run();
	const late = checkout.annotate({ name: "too late" });

	// Then: the span holds both events in order, and the late one was
	// refused
	assertEquals(
		exporter.spans.map(({ events }) => events),
		[
			[
				{ time: CART_LOADED_AT, name: "cart loaded", attributes: {} },
				{
					time: CARD_DECLINED_AT,
					name: "card declined",
					attributes: { retry: 1 },
				},
			],
		],
		"the span should carry its events in order, with their times",
	);

	assert(
		late.isErrAnd(({ kind }) => kind === "AlreadyEnded"),
		"an event after the end should be refused",
	);
});

Deno.test("a scoped span ends with its work, and records the error when the work panics", () => {
	// Given: a tracer whose scopes run under a quiet panic runtime
	const { tracer, reported } = virtualTracer();
	const exporter = collect(tracer.spans);

	// When: one scoped span's work returns, and another's throws
	const fine = tracer.inSpan({ name: "load", work: () => ROWS });
	const broken = tracer.inSpan({
		name: "save",
		work: (): number => {
			throw new Error("disk full");
		},
	});

	// Then: each span ended with its work, the failed one with the error,
	// and the caller still holds each work's own outcome
	assertEquals(
		exporter.spans.map(({ name, status }) => ({ name, status })),
		[
			{ name: "load", status: { code: "ok" } },
			{ name: "save", status: { code: "error", message: "Error: disk full" } },
		],
		"a span should end with its work's outcome",
	);

	assert(
		fine
			.poll()
			.expectReady("sync work settles at once")
			.isOkAnd((n) => n === ROWS),
		// {}
		"the returning work's outcome should reach its caller",
	);

	assert(
		broken.poll().expectReady("sync work settles at once").isPanicked(),
		"the throwing work's panic should reach its caller as Panicked",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");
});

Deno.test("an async scoped span ends when its work settles, on the clock's time", async () => {
	// Given: a tracer on a virtual clock
	const { tracer, scheduler } = virtualTracer();
	const exporter = collect(tracer.spans);

	// When: a scoped span's work waits 30ms on the clock
	const fetched = tracer.inSpan({
		name: "fetch",
		work: async (span) => {
			await sleep({ scheduler, delay: FETCH_MS });
			span.annotate({ name: "first byte" });
			return "ok";
		},
	});
	scheduler.run();
	await fetched.wait();

	// Then: the span ended once the work settled, with its event
	assertEquals(
		exporter.spans.map(({ start, end, events }) => ({ start, end, events })),
		[
			{
				start: 0,
				end: FETCH_MS,
				events: [{ time: FETCH_MS, name: "first byte", attributes: {} }],
			},
		],
		"the span should end when its async work settles",
	);
});

Deno.test("shutting down ends every open scope before the stream closes", async () => {
	// Given: a scoped span whose work waits on a timer that never fires
	const { tracer, scheduler } = virtualTracer();
	const exporter = collect(tracer.spans);
	const stuck = tracer.inSpan({
		name: "long poll",
		work: () => sleep({ scheduler, delay: ORPHAN_MS }),
	});

	// When: the tracer shuts down while the work is still running
	await tracer.shutdown();

	// Then: the exporter heard the span, ended by the shutdown, and only
	// then the stream's end; the work itself is still pending
	assertEquals(
		exporter.heard,
		["long poll", "end"],
		"the open span should be sent before the stream closes",
	);

	assertEquals(
		exporter.spans.map(({ status }) => status),
		[SHUTDOWN_STATUS],
		"the shutdown should be the span's status",
	);

	assert(stuck.poll().isPending(), "the work itself should still be running");

	// Then: the timer is cleared, so the test leaves nothing queued
	scheduler.run();
	await stuck.wait();

	assertEquals(
		exporter.spans.length,
		1,
		"the work settling later should not end its span again",
	);
});

Deno.test("a span ended twice, or after shutdown, is refused, and the caller can tell which", async () => {
	// Given: a tracer with one span ended and one still open
	const { tracer } = virtualTracer();
	const exporter = collect(tracer.spans);
	const done = tracer.startSpan({ name: "done" });
	const open = tracer.startSpan({ name: "open" });
	done.end();

	// When: the ended span is ended again, and the open one is ended after
	// the tracer shut down
	const twice = done.end();
	await tracer.shutdown();
	const afterShutdown = open.end();

	// Then: each refusal says why, and only the first end reached the stream
	assertEquals(
		[twice, afterShutdown],
		[
			Err({ kind: "AlreadyEnded", spanId: "s1" }),
			Err({ kind: "TracerShutDown" }),
		],
		"each refusal should name its reason",
	);

	assertEquals(
		exporter.heard,
		["done", "end"],
		"only the first end should reach the exporter",
	);
});

Deno.test("head sampling decides by trace id, so a trace is kept or dropped whole", () => {
	// Given: an exporter behind a sampler that keeps about half of all
	// traces
	const { tracer } = virtualTracer();
	const sampled = collect(tracer.spans.filter(traceIdRatio(HALF)));

	// When: six traces of three spans each end, children first
	for (let i = 0; i < 6; i += 1) {
		const root = tracer.startSpan({ name: "root" });
		tracer.startSpan({ name: "child", parent: root.context }).end();
		tracer.startSpan({ name: "child", parent: root.context }).end();
		root.end();
	}

	// Then: the sample holds two traces, each with all three of its spans
	assertEquals(
		sampled.spans.map(({ traceId, name }) => `${traceId} ${name}`),
		["t2 child", "t2 child", "t2 root", "t5 child", "t5 child", "t5 root"],
		"the sampler should keep whole traces, decided by their ids",
	);
});

Deno.test("tail sampling keeps a trace that errored or ran slow, and drops a quick, clean one", () => {
	// Given: an exporter behind a tail sampler
	const { tracer, scheduler } = virtualTracer();
	const kept = collect(
		tracer.spans.through(
			tailSample({ slowerThan: SLOW_MS, orphanAfter: ORPHAN_MS, scheduler }),
		),
	);

	// When: a quick trace ends cleanly, a quick one has a failed child, and
	// a clean one's root runs 150ms
	const quick = tracer.startSpan({ name: "quick" });
	tracer.startSpan({ name: "quick child", parent: quick.context }).end();
	quick.end();
	const failing = tracer.startSpan({ name: "failing" });
	const failingChild = tracer.startSpan({
		name: "failing child",
		parent: failing.context,
	});
	failingChild.end({ code: "error", message: "timeout" });
	failing.end();
	const slow = tracer.startSpan({ name: "slow" });
	scheduler.schedule({ work: () => void slow.end(), delay: 150 });
	scheduler.run();

	// Then: the failing trace and the slow one were kept whole, children
	// first, and the quick one was dropped
	assertEquals(
		kept.heard,
		["failing child", "failing", "slow"],
		"only the interesting traces should pass",
	);
});

Deno.test("tail sampling flushes a trace whose root never ends, and what it holds at the end", async () => {
	// Given: an exporter behind a tail sampler, and two traces whose roots
	// never end: one child ends at 0ms, another at 500ms
	const { tracer, scheduler } = virtualTracer();
	const kept = collect(
		tracer.spans.through(
			tailSample({ slowerThan: SLOW_MS, orphanAfter: ORPHAN_MS, scheduler }),
		),
	);
	const lost = tracer.startSpan({ name: "lost root" });
	tracer.startSpan({ name: "orphan", parent: lost.context }).end();
	const late = tracer.startSpan({ name: "late root" });
	scheduler.schedule({
		work: () => {
			tracer.startSpan({ name: "straggler", parent: late.context }).end();
		},
		delay: 500,
	});

	// When: the clock runs past the first trace's timeout, then the tracer
	// shuts down
	let shutdown: Promise<void> | undefined;
	let shutdownPending: readonly number[] | undefined;
	scheduler.schedule({
		work: () => {
			shutdown = tracer.shutdown();
			shutdownPending = scheduler.pending();
		},
		delay: SHUTDOWN_AT,
	});
	scheduler.run();
	await shutdown;

	// Then: the orphan was flushed at its timeout, the straggler at the
	// stream's end, before the end itself, and no timer was left queued
	assertEquals(
		kept.heard,
		["orphan", "straggler", "end"],
		"orphaned traces should be flushed at their timeout, or at the end",
	);

	assertEquals(
		shutdownPending,
		[],
		"the straggler's timeout should have been canceled at the end",
	);
});
