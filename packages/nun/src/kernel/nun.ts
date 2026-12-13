/**
 * The kernel: the {@linkcode Nun}, one node that holds its observers and
 * delivers signals to them synchronously, in order. Internal: the package
 * never exports it, so users hold only its views.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { describeThrown } from "@sekhmet/panic/mini/describe";
import { isOk, type Outcome } from "@sekhmet/panic/outcome/mini";
import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini/unwrap";
import { poll } from "@sekhmet/vow/mini";
import type { GraphNode as MainGraphNode } from "@/src/graph/main/mod.ts";
import type { GraphNode } from "@/src/graph/mini/graph.ts";
import { Next, type Signal } from "@/src/signal/mini/core.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { unwrapEnded, unwrap as unwrapNext } from "@/src/signal/mini/unwrap.ts";
import type { EventId, SubjectId, Tracer } from "@/src/trace/trace.ts";
import {
	Delivery,
	Finished,
	Linked,
	type LinkRecord,
	type NunRecord,
	Opened,
	Sent,
	type SignalKind,
	Unlinked,
} from "@/src/trace-record/mini/core.ts";

/**
 * A synchronous sink: it hears each signal as it is delivered.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export type Observer<T, R> = (signal: Signal<T, R>) => void;

/** Stops an observer hearing a node. Calling it again does nothing. */
export type Detach = () => void;

/**
 * A node's place in the event graph: what it reads and what reads it,
 * built once per node the first time it is asked for. It holds closures
 * over the node, never the node, so nothing reached through it can
 * deliver, observe or detach. Only nun's own code reaches it, through a
 * view's audience or census and {@linkcode GRAPH_KEY}: it caches the
 * node's handles, one per form, so no value a user holds may lead to it.
 */
export interface Place {
	/** What the node is called, if it was given a name. */
	readonly label: string | undefined;
	/** The nodes it reads, one per link, in the order they attached. */
	readonly sources: () => readonly Place[];
	/**
	 * One per observer attached, in the order they attached: the node an
	 * operator's observer feeds, or `undefined` for a plain subscription.
	 */
	readonly listeners: () => readonly (Place | undefined)[];
	/** Whether the node has taken its end, so it refuses every later signal. */
	readonly ended: () => boolean;
	/** The node's one mini handle, built by `build` the first time it is asked for. */
	readonly miniHandle: (build: () => GraphNode) => GraphNode;
	/** The node's one main handle, built by `build` the first time it is asked for. */
	readonly mainHandle: (build: () => MainGraphNode) => MainGraphNode;
}

/**
 * A node an observer feeds: an operator's output, which records the node
 * it reads while its observer is attached there.
 */
export interface Feed {
	/** The node's place, read-only. */
	readonly place: () => Place;
	/** Records a source, as an observer feeding this node attaches to it. */
	readonly addSource: (source: Feed) => void;
	/** Forgets one link to a source, as that observer detaches. */
	readonly removeSource: (source: Feed) => void;
	/**
	 * The node's subject id, if `tracer` traces it, so a traced source can
	 * record its link to it.
	 */
	readonly subject: (tracer: Tracer) => SubjectId | undefined;
}

/**
 * How an observer attaches: the observer, and the node it feeds, if it is
 * an operator's; a plain subscription feeds none.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface Link<T, R> {
	/** What hears each signal. */
	readonly observer: Observer<T, R>;
	/** The node the observer feeds, so each node knows its sources. */
	readonly into?: Feed | undefined;
}

/**
 * Hears a node's headcount change: each observer attaching (`joined`) or
 * detaching (`left`), with the count it leaves, then `finished` once the
 * node has ended and its last observer is gone.
 */
export interface Watcher {
	/** An observer attached, leaving `count`. */
	readonly joined: (count: number) => void;
	/** An observer detached, leaving `count`. */
	readonly left: (count: number) => void;
	/** The node ended, and nothing can attach any more. */
	readonly finished: () => void;
}

/** Stops a watcher hearing a node's headcount. Calling it again does nothing. */
export type Unwatch = () => void;

/**
 * A headcount, read-only: how many observers are attached, and a way to
 * hear it change. A view holds this, never the node. A derived sender's
 * counts over its targets and is no node's.
 */
export interface Census {
	/** The observers attached now. */
	readonly observers: () => number;
	/** Hears each change from now on. */
	readonly watch: (watcher: Watcher) => Unwatch;
}

/**
 * A node's census: its headcount, and its place in the event graph, which
 * a receiver and an operator's sink reach it through.
 */
export interface NodeCensus extends Census {
	/**
	 * The node's place in the event graph, opened only with
	 * {@linkcode GRAPH_KEY}: any other key panics.
	 */
	readonly place: (key: typeof GRAPH_KEY) => Place;
}

/**
 * What opens a view's way to its node's place: nun's own code passes it as
 * an argument, and no value ever holds it, so no route from a value a user
 * holds (own or symbol keys, `getStructParams`) reaches it. A receiver's
 * census and an operator's sink open their node's place only for this
 * key, so a handle a user holds is a representation, never a way to the
 * cache behind it.
 */
export const GRAPH_KEY: unique symbol = Symbol("nun.graphKey");

/** The facts of a `nun/ForgedGraphKey` issue: what kind of key was given. */
interface ForgedGraphKeyInfo {
	readonly key: string;
}

/**
 * A way to a node's place that opens only for {@linkcode GRAPH_KEY}, so a
 * census or an operator's sink can carry it where a user can reach it.
 *
 * @param place Reads the node's place
 * @returns Reads it for the key, and panics with `nun/ForgedGraphKey` for
 *   any other
 */
export function keyedPlace(
	place: () => Place,
): (key: typeof GRAPH_KEY) => Place {
	return (key) => {
		if (key !== GRAPH_KEY) {
			raiseToPanic(
				issue<ForgedGraphKeyInfo>({
					value: { key: typeof key },
					code: "nun/ForgedGraphKey",
					message:
						"Only nun opens a node's place in the event graph; read it through a graph handle.",
				}),
			);
		}
		return place();
	};
}

/**
 * A node's census: its headcount, a way to hear it change, and its place,
 * opened only with {@linkcode GRAPH_KEY}. Build it once per node.
 *
 * @param node The node
 * @returns Its census
 */
export function censusOf<T, R>(node: Nun<T, R>): NodeCensus {
	return {
		observers: () => node.observers(),
		watch: (watcher) => node.watch(watcher),
		place: keyedPlace(() => node.place()),
	};
}

/**
 * The key of a receiver's way to observe its node. No public module exports
 * it, so only nun's own code reaches a receiver's node: `subscribe` is the
 * one public way in.
 */
export const OBSERVE: unique symbol = Symbol("nun.observe");

/**
 * The key of a receiver's census: its node's headcount. No public module
 * exports it; a view's audience is built over it.
 */
export const CENSUS: unique symbol = Symbol("nun.census");

/**
 * The key of a view's mini audience, built once per view: a receiver's
 * params, a sender and an operator's sink each hold one under it. No public
 * module exports it, so mini's `audience` is the one way in.
 */
export const AUDIENCE: unique symbol = Symbol("nun.audience");

/**
 * The key of an operator's sink's way to its output's place in the event
 * graph (a receiver reaches its node's through its census). No public
 * module exports it, and the way opens only with {@linkcode GRAPH_KEY}, so
 * mini's `graphNode` and main's `meta.node()` are the ways in, and they
 * hand out a handle, never the place. A sender has none: it is no node in
 * the graph.
 */
export const PLACE: unique symbol = Symbol("nun.place");

/**
 * The key of the panic runtime a sender was built with, which the senders
 * derived from it (`preprocess`, `filter`, `fanOut`) run their callbacks and
 * lifetimes under. No public module exports it.
 */
export const PANICS: unique symbol = Symbol("nun.panics");

/**
 * The key of the end a receiver's close delivers, which the views built
 * over it inherit. No public module exports it, so userland can't hand a
 * view another closer.
 */
export const CLOSED: unique symbol = Symbol("nun.closed");

/**
 * A traced node's side of its trace: the tracer it reports to, the id the
 * tracer gave it, and the ids of the sends still in its mailbox, oldest
 * first, so each delivery names the send that queued it (`undefined` for
 * a send whose `begin` threw, so the rest stay in step). It also keeps
 * the send of the end it delivered, and of the latest value it delivered,
 * so a late observer's delivery names the send it hears.
 */
interface NodeTrace {
	readonly tracer: Tracer;
	readonly id: SubjectId;
	readonly sent: (EventId | undefined)[];
	/** The send of the end the node delivered, once it has. */
	endSent: EventId | undefined;
	/** The send of the latest value a replaying node delivered. */
	latestSent: EventId | undefined;
}

/**
 * The key of the tracer a receiver's node reports to, which the operators
 * built over the receiver inherit, as they do its `panics`. No public
 * module exports it, so only nun's own code reads it; `getStructParams`
 * and symbol keys reach it as a documented break-glass, never an ordinary
 * way in (thoth T3).
 */
export const TRACER: unique symbol = Symbol("nun.tracer");

/** One observer's place in a node; two observes of the same function are two entries. */
interface Entry<T, R> {
	readonly observer: Observer<T, R>;
	/** The node the observer feeds, or `undefined` for a plain subscription. */
	readonly into: Feed | undefined;
	/** Set by its detach, so a greeting still in the mailbox attaches nothing. */
	detached: boolean;
}

/**
 * What the trampoline holds: a signal for every observer, as is, so the
 * hot path allocates no wrapper; a greeting that attaches one observer; or
 * a step of the node's own, a function (telling its watchers a count
 * changed).
 */
type Mail<T, R> = Signal<T, R> | { readonly greet: Entry<T, R> } | (() => void);
// {}

/**
 * The node. It knows nothing of sending or receiving: it holds observers
 * and delivers to them.
 *
 * - **Trampolined.** A signal delivered while the node is delivering is
 *   queued, not recursed into, so order holds and the stack stays bounded.
 *   So is every headcount change: watchers hear it in mailbox order,
 *   behind all mail queued before it, never in the middle of a delivery.
 *   Its count is the one it left when it happened, so by the time it is
 *   heard it can be stale against `observers()`; act on `observers()`.
 * - **Nothing after the end.** The first `Ended` it takes closes it: later
 *   signals are refused with that end's outcome. Once the end is
 *   delivered, its observers are released, and a late observer hears the
 *   end at once.
 * - **Isolated observers.** Each observer runs inside `catchUnwind`, so one
 *   that throws is reported as a panic and detached, and the rest still
 *   hear the signal.
 * - **Detached means deaf.** An observer detached during a delivery hears
 *   nothing more, not even the rest of that delivery.
 * - **Counted.** It counts its observers, and tells its watchers each
 *   change. A node nobody watches keeps only the count.
 * - **Replaying, if asked.** A node built with `latest` greets each new
 *   observer with the latest value it delivered, in mailbox order, so the
 *   greeting never overtakes a value queued before it.
 * - **Linked.** An observer attached with the node it feeds (`into`)
 *   records this node among that node's sources while it is attached, so
 *   each node knows what it reads and what reads it. A node with one
 *   source keeps it in a field; its place and handles are built only when
 *   asked for.
 * - **Traced, if asked.** A node built with a `tracer` reports to it: it
 *   opens itself (`Opened`), wraps each send it takes in a `Sent` span and
 *   each delivery in a `Delivery` span that names the send that queued it
 *   (it does the work itself, between the tracer's `begin` and `end`;
 *   a late observer's end or replayed value is a `Delivery` to one
 *   observer, naming the send it hears),
 *   records each link to an operator's output traced by the same tracer
 *   (`Linked`, `Unlinked`) and its finish (`Finished`), and tells the
 *   tracer each handle it builds (`identify`). Each tracer call is
 *   isolated: one that throws is reported through `panics` as
 *   `nun/TracerThrew`, the node finishes its own state change, and it
 *   keeps calling the tracer after. An untraced node pays one
 *   `undefined` check per send, delivery, link and finish.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export class Nun<T, R> {
	readonly #panics: PanicBoundary;
	readonly #entries: Set<Entry<T, R>> = new Set();
	readonly #mailbox: Mail<T, R>[] = [];
	#end: Signal<T, R> | undefined;
	#ended = false;
	#delivering = false;
	#latest: { readonly value: T } | undefined;
	#watchers: Set<Watcher> | undefined;
	#finished = false;
	#source: Feed | undefined;
	#moreSources: Feed[] | undefined;
	#place: Place | undefined;
	#feed: Feed | undefined;
	readonly #label: string | undefined;
	readonly #trace: NodeTrace | undefined;

	/**
	 * @param options The boundary each observer runs inside, so one that
	 *   throws is a reported panic; for a replaying node, the value it
	 *   greets observers with until it delivers another; what it is called
	 *   in the event graph; and the tracer it reports to, if any
	 */
	constructor({
		panics,
		latest,
		label,
		tracer,
	}: {
		readonly panics: PanicBoundary;
		readonly latest?: { readonly value: T };
		readonly label?: string | undefined;
		readonly tracer?: Tracer | undefined;
	}) {
		this.#panics = panics;
		this.#latest = latest;
		this.#label = label;
		this.#trace = traceOf({ panics, tracer, label });
	}

	/**
	 * The tracer the node reports to, which the operators built over it
	 * inherit.
	 *
	 * @returns The tracer, or `undefined` for an untraced node
	 */
	tracer(): Tracer | undefined {
		return this.#trace?.tracer;
	}

	/**
	 * Adds an observer. On a node whose end was delivered, the observer
	 * hears that end at once and holds no place. On a replaying node, it is
	 * attached and greeted with the latest value in its turn.
	 *
	 * @param observer The observer
	 * @returns Detaches it
	 */
	observe(observer: Observer<T, R>): Detach {
		return this.observeLink({ observer });
	}

	/**
	 * Adds an observer, as `observe` does, recording this node among the
	 * sources of the node it feeds, if any, while it is attached.
	 *
	 * @param link The observer, and the node it feeds
	 * @returns Detaches it
	 */
	observeLink({ observer, into }: Link<T, R>): Detach {
		const end = this.#end;
		if (this.#ended && end !== undefined) {
			this.#greetLate({ observer, signal: end });
			return () => {};
		}
		const entry: Entry<T, R> = { observer, into, detached: false };
		if (this.#latest === undefined) {
			this.#attach(entry);
		} else {
			this.#post({ greet: entry });
		}
		return () => {
			entry.detached = true;
			this.#detach(entry);
		};
	}

	/**
	 * Delivers a signal to every observer, or queues it behind the delivery
	 * in progress.
	 *
	 * @param signal The signal
	 * @returns `Ok` if the node took it, or `Err` of the outcome the node
	 *   already ended with
	 */
	deliver(signal: Signal<T, R>): Result<void, Outcome<R>> {
		const end = this.#end;
		if (end !== undefined) {
			return Err(unwrapEnded(end));
		}
		if (isEnded(signal)) {
			this.#end = signal;
		}
		const trace = this.#trace;
		if (trace === undefined) {
			this.#post(signal);
		} else {
			this.#tracedPost({ trace, signal });
		}
		return Ok(undefined);
	}

	/** Posts a signal inside a `Sent` span, which its delivery names. */
	#tracedPost({
		trace,
		signal,
	}: {
		readonly trace: NodeTrace;
		readonly signal: Signal<T, R>;
	}): void {
		this.#span({
			trace,
			record: Sent({ node: trace.id, signal: kindOf(signal) }),
			causes: [],
			work: (id) => {
				trace.sent.push(id);
				this.#post(signal);
			},
		});
	}

	/**
	 * Does `work` inside a span: the tracer's `begin`, then the work, then
	 * its `end` in a `finally`, each tracer call isolated, so the work runs
	 * once whatever the tracer does.
	 */
	#span({
		trace,
		record,
		causes,
		work,
	}: {
		readonly trace: NodeTrace;
		readonly record: NunRecord;
		readonly causes: readonly EventId[];
		readonly work: (id: EventId | undefined) => void;
	}): void {
		const id = this.#safely({
			call: "begin",
			run: () => trace.tracer.begin({ record, causes }),
		});
		let aborted = true;
		try {
			work(id);
			aborted = false;
		} finally {
			if (id !== undefined) {
				this.#safely({
					call: "end",
					run: () => trace.tracer.end({ of: id, aborted }),
				});
			}
		}
	}

	/** Records an instant, isolated. */
	#fact({
		trace,
		record,
	}: {
		readonly trace: NodeTrace;
		readonly record: NunRecord;
	}): void {
		this.#safely({ call: "fact", run: () => trace.tracer.fact({ record }) });
	}

	/**
	 * Calls the tracer, isolated: a throw is reported through the node's
	 * `panics` as a `nun/TracerThrew` panic, and the node carries on.
	 *
	 * @returns What the call returned, or `undefined` if it threw
	 */
	#safely<V>({
		call,
		run,
	}: {
		readonly call: TracerCall;
		readonly run: () => V;
	}): V | undefined {
		return callTracer({ panics: this.#panics, call, run });
	}

	/**
	 * How many observers are attached now.
	 *
	 * @returns The count
	 */
	observers(): number {
		return this.#entries.size;
	}

	/**
	 * Tells `watcher` each headcount change from now on, then `finished`
	 * once the node has ended. On a node that already finished, it hears
	 * `finished` at once.
	 *
	 * @param watcher What hears the changes
	 * @returns Stops it hearing them
	 */
	watch(watcher: Watcher): Unwatch {
		if (this.#finished) {
			watcher.finished();
			return () => {};
		}
		this.#watchers ??= new Set();
		const watchers = this.#watchers;
		watchers.add(watcher);
		return () => {
			watchers.delete(watcher);
		};
	}

	/**
	 * The node's place in the event graph, read-only, built the first time
	 * it is asked for.
	 *
	 * @returns Its place
	 */
	place(): Place {
		if (this.#place !== undefined) {
			return this.#place;
		}
		const place: Place = {
			label: this.#label,
			sources: () => this.#sources().map((source) => source.place()),
			listeners: () => {
				return [...this.#entries].map((entry) => entry.into?.place());
			},
			ended: () => this.#end !== undefined,
			miniHandle: memo<GraphNode>(this.#identify()),
			mainHandle: memo<MainGraphNode>(this.#identify()),
		};
		this.#place = place;
		return place;
	}

	/**
	 * The node as an observer's `into` sees it: a frozen view of closures
	 * that records and forgets sources and reads the node's place and
	 * subject, built once. It is what the node hands the node it feeds, and
	 * what operators link with, never the node itself, so nothing that holds
	 * a feed can deliver, observe or reach the node's tracer.
	 *
	 * @returns Its feed
	 */
	feed(): Feed {
		if (this.#feed !== undefined) {
			return this.#feed;
		}
		const feed: Feed = Object.freeze({
			place: () => this.place(),
			addSource: (source: Feed) => {
				this.#addSource(source);
			},
			removeSource: (source: Feed) => {
				this.#removeSource(source);
			},
			subject: (tracer: Tracer) => {
				const trace = this.#trace;
				return trace?.tracer === tracer ? trace.id : undefined;
			},
		});
		this.#feed = feed;
		return feed;
	}

	/** Records a source: an observer feeding this node attached to it. */
	#addSource(source: Feed): void {
		if (this.#source === undefined) {
			this.#source = source;
			return;
		}
		this.#moreSources ??= [];
		this.#moreSources.push(source);
	}

	/** Forgets one link to a source: an observer feeding this node detached. */
	#removeSource(source: Feed): void {
		const more = this.#moreSources;
		if (this.#source === source) {
			this.#source = more?.shift();
			return;
		}
		const at = more?.indexOf(source) ?? -1;
		if (more !== undefined && at >= 0) {
			more.splice(at, 1);
		}
	}

	#sources(): readonly Feed[] {
		const source = this.#source;
		if (source === undefined) {
			return [];
		}
		return [source, ...(this.#moreSources ?? [])];
	}

	#post(mail: Mail<T, R>): void {
		this.#mailbox.push(mail);
		if (!this.#delivering) {
			this.#drain();
		}
	}

	#attach(entry: Entry<T, R>): void {
		this.#entries.add(entry);
		entry.into?.addSource(this.feed());
		this.#changed("joined");
		const trace = this.#trace;
		if (trace !== undefined && entry.into !== undefined) {
			this.#traceLink({ trace, into: entry.into, record: Linked });
		}
	}

	#detach(entry: Entry<T, R>): void {
		if (this.#entries.delete(entry)) {
			entry.into?.removeSource(this.feed());
			this.#changed("left");
			const trace = this.#trace;
			if (trace !== undefined && entry.into !== undefined) {
				this.#traceLink({ trace, into: entry.into, record: Unlinked });
			}
		}
	}

	/**
	 * Records a link to the node an observer feeds, if it is traced by the
	 * same tracer. Called only for a traced node and a feeding observer, so
	 * an untraced attach builds nothing.
	 */
	#traceLink({
		trace,
		into,
		record,
	}: {
		readonly trace: NodeTrace;
		readonly into: Feed;
		readonly record: (link: LinkRecord) => NunRecord;
	}): void {
		const to = into.subject(trace.tracer);
		if (to !== undefined) {
			this.#fact({ trace, record: record({ from: trace.id, to }) });
		}
	}

	/** Tells the tracer each handle the node builds, if it has one that asks. */
	#identify(): ((handle: GraphNode | MainGraphNode) => void) | undefined {
		const trace = this.#trace;
		if (trace?.tracer.identify === undefined) {
			return undefined;
		}
		// Called through the tracer, so a tracer that is a class keeps its `this`
		return (handle) => {
			this.#safely({
				call: "identify",
				run: () => trace.tracer.identify?.({ subject: trace.id, handle }),
			});
		};
	}

	/** Queues the change for the watchers there are now, if any. */
	#changed(change: "joined" | "left"): void {
		const watchers = this.#watchers;
		if (watchers === undefined || watchers.size === 0) {
			return;
		}
		const count = this.#entries.size;
		const told = [...watchers];
		this.#post(() => {
			for (const watcher of told) {
				if (watchers.has(watcher)) watcher[change](count);
			}
		});
	}

	/** Queues `finished` for every watcher, after the changes before it. */
	#finish(): void {
		this.#finished = true;
		const trace = this.#trace;
		if (trace !== undefined) {
			this.#fact({ trace, record: Finished({ node: trace.id }) });
		}
		const watchers = this.#watchers;
		if (watchers === undefined) {
			return;
		}
		this.#post(() => {
			const told = [...watchers];
			watchers.clear();
			for (const watcher of told) {
				watcher.finished();
			}
		});
	}

	#drain(): void {
		this.#delivering = true;
		try {
			for (
				let mail = this.#mailbox.shift();
				mail !== undefined;
				mail = this.#mailbox.shift()
			) {
				if (typeof mail === "function") {
					mail();
				} else if ("greet" in mail) {
					this.#greet(mail.greet);
				} else if (this.#trace === undefined) {
					this.#broadcast(mail);
				} else {
					this.#tracedBroadcast({ trace: this.#trace, signal: mail });
				}
			}
		} finally {
			this.#delivering = false;
		}
	}

	#broadcast(signal: Signal<T, R>): void {
		const ends = isEnded(signal);
		if (ends) {
			this.#ended = true;
		} else if (this.#latest !== undefined) {
			this.#latest = { value: unwrapNext(signal) };
		}
		for (const entry of [...this.#entries]) {
			if (
				this.#entries.has(entry) &&
				!this.#call({ observer: entry.observer, signal })
			) {
				this.#detach(entry);
			}
		}
		if (ends) {
			for (const entry of [...this.#entries]) {
				this.#detach(entry);
			}
			this.#finish();
		}
	}

	/** Delivers a signal inside a `Delivery` span caused by its send. */
	#tracedBroadcast({
		trace,
		signal,
	}: {
		readonly trace: NodeTrace;
		readonly signal: Signal<T, R>;
	}): void {
		const sent = trace.sent.shift();
		if (isEnded(signal)) {
			trace.endSent = sent;
		} else if (this.#latest !== undefined) {
			trace.latestSent = sent;
		}
		this.#span({
			trace,
			record: Delivery({
				node: trace.id,
				signal: kindOf(signal),
				observers: this.#entries.size,
			}),
			causes: sent === undefined ? [] : [sent],
			work: () => {
				this.#broadcast(signal);
			},
		});
	}

	/** Attaches an observer in its turn, and greets it with the latest value. */
	#greet(entry: Entry<T, R>): void {
		const end = this.#end;
		if (entry.detached) {
			return;
		}
		if (this.#ended && end !== undefined) {
			this.#greetLate({ observer: entry.observer, signal: end });
			return;
		}
		this.#attach(entry);
		const latest = this.#latest;
		if (
			latest !== undefined &&
			!this.#greetLate({
				observer: entry.observer,
				signal: Next(latest.value),
			})
		) {
			this.#detach(entry);
		}
	}

	/**
	 * Delivers to one observer what it missed (the end, or the latest
	 * value), inside a `Delivery` span to that one observer, caused by the
	 * send it hears, if the node is traced.
	 *
	 * @returns Whether the observer heard it without throwing
	 */
	#greetLate({
		observer,
		signal,
	}: {
		readonly observer: Observer<T, R>;
		readonly signal: Signal<T, R>;
	}): boolean {
		const trace = this.#trace;
		if (trace === undefined) {
			return this.#call({ observer, signal });
		}
		const sent = isEnded(signal) ? trace.endSent : trace.latestSent;
		let heard = false;
		this.#span({
			trace,
			record: Delivery({
				node: trace.id,
				signal: kindOf(signal),
				observers: 1,
			}),
			causes: sent === undefined ? [] : [sent],
			work: () => {
				heard = this.#call({ observer, signal });
			},
		});
		return heard;
	}

	#call({
		observer,
		signal,
	}: {
		readonly observer: Observer<T, R>;
		readonly signal: Signal<T, R>;
	}): boolean {
		const heard = this.#panics.catchUnwind(() => {
			observer(signal);
		});
		// An observer returns nothing, so its boundary settles before it returns
		return isOk(expectReady(poll(heard), "an observer runs synchronously"));
	}
}

/**
 * Opens a node with its tracer, if it has one. A tracer whose `open`
 * throws is reported, and the node runs untraced: it has no id to name.
 */
function traceOf({
	panics,
	tracer,
	label,
}: {
	readonly panics: PanicBoundary;
	readonly tracer: Tracer | undefined;
	readonly label: string | undefined;
}): NodeTrace | undefined {
	if (tracer === undefined) {
		return undefined;
	}
	const id = callTracer({
		panics,
		call: "open",
		run: () => {
			return tracer.open((subject) => {
				return Opened(label === undefined ? { subject } : { subject, label });
			});
		},
	});
	if (id === undefined) {
		return undefined;
	}
	return { tracer, id, sent: [], endSent: undefined, latestSent: undefined };
}

/** The `Tracer` member a node called: what a `nun/TracerThrew` names. */
type TracerCall = "open" | "fact" | "begin" | "end" | "identify";

/**
 * The facts of a `nun/TracerThrew` issue: the tracer member that threw,
 * and what it threw.
 */
interface TracerThrewInfo {
	readonly call: TracerCall;
	readonly cause: unknown;
}

/**
 * Calls a tracer under `panics`: a throw is reported as a
 * `nun/TracerThrew` panic, caused by an issue holding what it threw, and
 * the caller carries on, as a node does past a throwing observer.
 *
 * @returns What the call returned, or `undefined` if it threw
 */
function callTracer<V>({
	panics,
	call,
	run,
}: {
	readonly panics: PanicBoundary;
	readonly call: TracerCall;
	readonly run: () => V;
}): V | undefined {
	const caught = panics.catchUnwind(() => {
		try {
			// Boxed, so a tracer that returns a thenable can't make the boundary wait
			return { value: run() };
		} catch (thrown) {
			return raiseToPanic(
				issue<TracerThrewInfo>({
					value: { call, cause: thrown },
					code: "nun/TracerThrew",
					message: "A tracer threw; the node reported it and carried on.",
					hint: "A tracer records; fix the tracer, since the node keeps calling it.",
				}),
				{ message: `the tracer's ${call} threw ${describeThrown(thrown)}` },
			);
		}
	});
	const outcome = expectReady(poll(caught), "a tracer call runs synchronously");
	return isOk(outcome) ? unwrapOutcome(outcome).value : undefined;
}

/** The kind of a signal, as a record names it. */
function kindOf<T, R>(signal: Signal<T, R>): SignalKind {
	return isEnded(signal) ? "Ended" : "Next";
}

/**
 * A value built by the first `build` it is given, and kept: a handle's
 * cache, which tells `identify` the value it built, if given one.
 */
function memo<H>(identify?: (built: H) => void): (build: () => H) => H {
	let held: { readonly value: H } | undefined;
	return (build) => {
		if (held === undefined) {
			held = { value: build() };
			identify?.(held.value);
		}
		return held.value;
	};
}
