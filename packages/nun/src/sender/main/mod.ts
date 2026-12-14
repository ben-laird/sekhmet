/**
 * The `Sender` for method chaining: the write-only view of a node, handing
 * back main `Result`s. It sends values, ends the stream (`done`) and
 * closes, and can't observe.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun";
 * import type { Sender } from "@sekhmet/nun/sender";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender } = channel<string>({ panics: definePanicRuntime() });
 * const narrow: Sender<"a"> = sender;
 * assertEquals(narrow.send("a").isOk(), true);
 * ```
 *
 * @module
 */

import { Result } from "@sekhmet/enum/result";
import type { Result as MiniResult } from "@sekhmet/enum/result/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok } from "@sekhmet/panic/outcome";
import { Done, Ending } from "@/src/ending/main/mod.ts";
import type { Ending as MiniEnding } from "@/src/ending/mini/core.ts";
import type { GraphNode } from "@/src/graph/main/mod.ts";
import { frozen, openSender, type SenderKernel } from "@/src/kernel/seal.ts";
import type { Presence } from "@/src/presence/main/mod.ts";
import { mainAudience } from "@/src/receiver/main/forms.ts";
import type { Receiver } from "@/src/receiver/main/receiver.ts";
import { Ended, Next, Signal } from "@/src/signal/main/mod.ts";
import {
	derivedDeliver,
	fanningOut,
	filtering,
	type Pass,
	preprocessing,
} from "../mini/derive.ts";
import * as mini from "../mini/mod.ts";
import { type Reach, reachOf } from "../mini/reach.ts";

/**
 * Where a main sender's signals go: it takes a main signal, whose end is a
 * main `Outcome` of a main `Ending`, and returns a main `Result`: `Ok`, or
 * `Err` of how the stream already ended, a main `Ending`: `Done()` after
 * `done`, `Closed({ by: "sender" })` after `close`, `Closed({ by:
 * "receiver" })` once the receiver closed.
 *
 * @template T The type of the values
 */
export type Deliver<T> = (signal: Signal<T>) => Result<void, Ending>;

/**
 * Who's listening to a main view's node, as mini's
 * {@linkcode mini.Audience}, whose presence stream is a main receiver of
 * main `Presence`s. Read a main view's with `meta.audience()`; a
 * self-built main sender takes one, so forward what it delivers into:
 * `audience: inner.meta.audience()`.
 */
export interface Audience extends mini.Audience {
	/** A new main presence stream: the current count first, then every change. */
	readonly presence: () => Receiver<Presence, Ending>;
}

/**
 * What you read about a main view, never what you do to it: a main
 * `Sender`'s `meta`, and the base of a `Receiver`'s and an operator sink's
 * ({@linkcode NodeMeta}), set once as the view is built, so reading it
 * allocates nothing. What acts on the stream (`send`, `subscribe`,
 * `close`, `values`, `lifetime()`) stays on the view.
 */
export interface Meta {
	/**
	 * Who's listening to the view's node: its main audience, built once per
	 * view, so every call hands out the same one.
	 */
	readonly audience: () => Audience;
}

/**
 * What you read about a main view that is a node in nun's event graph, a
 * `Receiver` or an operator's sink: its audience, and its node. A sender
 * is no node in the graph, so its `meta` is a plain {@linkcode Meta}: a
 * channel's node is reached through its receiver.
 */
export interface NodeMeta extends Meta {
	/**
	 * The view's node in nun's event graph: a read-only handle, a
	 * representation of the node, never a way in. A receiver's is the node
	 * it reads, an operator's sink's the operator's output. The handle is
	 * main: its `listeners()` are main `Listener`s and its `sources()` main
	 * handles, and every main view of a node hands out the same one (mini's
	 * `graphNode` hands out the node's mini handle, another object). Its
	 * `listeners()` are always as many as `audience().observers()`.
	 */
	readonly node: () => GraphNode;
}

/**
 * The write-only view of a node, as mini's {@linkcode mini.Sender}, whose
 * `send` and `done` return main `Result`s of main `Ending`s: `Ok`, or `Err`
 * of how the stream already ended, the same `Ending` its subscribers heard.
 * It is contravariant in `T`: a
 * `Sender<string>` is a `Sender<"a">`.
 *
 * - `send(value)` delivers `Next(value)`;
 * - `done()` ends the stream: the producer finished
 *   (`Ended(Ok(Done()))`), and the sender's lifetime goes on;
 * - `close()` severs the connection, delivering
 *   `Ended(Ok(Closed({ by: "sender" })))`, and ends the sender's lifetime.
 *
 * Get one from `channel`.
 *
 * @template T The type of the values it sends
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unionKinds } from "@sekhmet/enum/core/mini";
 * import { channel } from "@sekhmet/nun";
 * import { Closed } from "@sekhmet/nun/ending";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * receiver.subscribe((signal) => void heard.push(unionKinds(signal)));
 *
 * assertEquals(sender.send("hi").isOk(), true);
 * receiver.close();
 * assertEquals(sender.send("late").unwrapErr(), Closed({ by: "receiver" }));
 * assertEquals(heard, ["Next", "Ended"]);
 * ```
 */
export class Sender<in T> extends mini.Sender<T> {
	readonly #deliver: Deliver<T>;

	/**
	 * What you read about the sender: `audience()`, the audience it was
	 * built with.
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * let paused = true;
	 * sender.meta.audience().presence().subscribe((signal) => {
	 * 	signal.inspect((presence) => {
	 * 		paused = presence.isLeftAnd(({ count }) => count === 0);
	 * 	});
	 * });
	 *
	 * const subscription = receiver.subscribe(() => {});
	 * assertEquals(paused, false);
	 * subscription.close();
	 * assertEquals(paused, true);
	 * ```
	 */
	readonly meta: Meta;

	/**
	 * Builds a sender over a way to deliver, and who's listening to it.
	 * `channel` builds the senders nun hands out; a sender over your own
	 * `deliver` is a write view of your own sink, hears main signals, and
	 * forwards its count from what it delivers into: a main channel's
	 * sender, a main receiver, or a main operator's sink. Its
	 * `meta.audience()` is that audience, so its presence ends when the
	 * audience's does.
	 *
	 * @param options How it delivers, who's listening to it, and the panic
	 *   runtime its lifetime runs its cleanups under
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { Sender } from "@sekhmet/nun/sender";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const inner = channel<number>({ panics });
	 * // A sender of words that delivers their lengths, counting inner's audience
	 * const words = new Sender<string>({
	 * 	deliver: (signal) => {
	 * 		if (signal.isNext()) return inner.sender.send(signal.unwrap().length);
	 * 		return inner.sender.done();
	 * 	},
	 * 	audience: inner.receiver.meta.audience(),
	 * 	panics,
	 * });
	 * inner.receiver.subscribe(() => {});
	 * assertEquals(words.meta.audience().observers(), 1);
	 * ```
	 */
	constructor({
		deliver,
		audience,
		panics,
	}: {
		readonly deliver: Deliver<T>;
		readonly audience: Audience;
		readonly panics: PanicBoundary;
	}) {
		super({
			deliver: (signal) => {
				return deliver(
					Signal.fromMini(signal).mapEnded((outcome) => {
						return outcome.map((ending) => Ending.fromMini(ending));
					}),
				);
			},
			audience,
			panics,
		});
		this.#deliver = deliver;
		this.meta = Object.freeze({ audience: () => audience });
	}

	/**
	 * Sends a value: delivers `Next(value)`. With no observers attached,
	 * the value is taken and lost, and the result is still `Ok`: ask its
	 * `meta.audience()` first if that matters.
	 *
	 * @param value The value
	 * @returns `Ok`, or `Err` of how the stream already ended: a main
	 *   `Done()` or `Closed({ by })`
	 */
	override send(value: T): Result<void, Ending> {
		return this.#deliver(Next(value));
	}

	/**
	 * Ends the stream: the producer finished. Delivers `Ended(Ok(Done()))`.
	 * The sender's lifetime goes on; `close` ends it. A stream that already
	 * ended refuses it: a second `done()` returns `Err(Done())`.
	 *
	 * @returns `Ok`, or `Err` of how the stream already ended: a main
	 *   `Done()` or `Closed({ by })`
	 */
	override done(): Result<void, Ending> {
		return this.#deliver(Ended(Ok(Done())));
	}
	/**
	 * A sender of `U` that runs `f` on each value before sending it to this
	 * sender: a contramap, turning a `Sender<T>` into a `Sender<U>` given
	 * `U → T`. An island writes its own events onto a wider bus with it.
	 *
	 * The derived sender is its own `Lifetime`, a narrower capability than
	 * this one: its `done()` and `close()` end only the view, and refuse its
	 * later sends with that `Ending`, while this sender's stream goes on for
	 * every other writer. Only a holder of this sender can end the stream.
	 *
	 * - **Refusals.** A send returns what this sender returns. Once it
	 *   refuses (its stream has ended for good), the view keeps that main
	 *   `Ending` and refuses every later send and `done()` with it.
	 * - **A throwing `f`** runs under this sender's panic runtime: the throw
	 *   is reported once, the view closes itself, and that send and every
	 *   later one are refused with `Closed({ by: "sender" })`. This sender is
	 *   untouched.
	 * - **Its `meta.audience()`** counts this sender's while the view is
	 *   live, since it describes where the view's sends would go. Once the
	 *   view has ended (closed, done, panicked, or keeping a refusal), it
	 *   counts nobody, and its presence stream hears a last
	 *   `Left({ count: 0 })` if its count was above 0, then ends, as a
	 *   closed receiver's does. Its presence holds main `Presence`s.
	 *
	 * @template U The type of the values the derived sender takes
	 * @param f Turns each value into one this sender sends
	 * @returns A main sender of `U`
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * const heard: number[] = [];
	 * receiver.subscribe((signal) => {
	 * 	signal.inspect((value) => void heard.push(value));
	 * });
	 *
	 * const words = sender.preprocess((word: string) => word.length);
	 * words.send("hello");
	 * words.close();
	 * assertEquals(sender.send(1).isOk(), true);
	 * assertEquals(heard, [5, 1]);
	 * ```
	 */
	preprocess<U>(f: (value: U) => T): Sender<U> {
		const { panics, audience } = openSender(this);
		const reach = reachOf({ audiences: [audience] });
		return this.#derive<U>({
			pass: preprocessing({
				panics,
				f,
				send: (value) => this.#deliver(Next(value)),
			}),
			reach,
			panics,
		});
	}

	/**
	 * A sender that sends to this sender only the values a predicate keeps.
	 * A value it drops is still `Ok`: the sender took it and chose not to
	 * pass it on, so `Err` still means only that the sender has ended.
	 *
	 * The derived sender is its own `Lifetime`, as `preprocess`'s is: its
	 * `done()` and `close()` end only the view, and this sender's stream
	 * goes on. Once this sender refuses, the view keeps that `Ending` and
	 * refuses with it. A throwing predicate runs under this sender's panic
	 * runtime, as `preprocess`'s `f` does: the throw is reported once, and
	 * the view closes itself. Its `meta.audience()` counts this sender's
	 * while the view is live, and nobody once it has ended, as
	 * `preprocess`'s does.
	 *
	 * @template SelfT The type of the values, this sender's (mini's
	 *   signature, with `self` as `this`)
	 * @param predicate Keeps a value by returning `true`
	 * @returns A main sender of the same values
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
	 * const heard: number[] = [];
	 * receiver.subscribe((signal) => {
	 * 	signal.inspect((value) => void heard.push(value));
	 * });
	 *
	 * const evens = sender.filter((n) => n % 2 === 0);
	 * assertEquals(evens.send(1).isOk(), true);
	 * evens.send(2);
	 * assertEquals(heard, [2]);
	 * ```
	 */
	filter<SelfT = T>(
		this: Sender<SelfT>,
		predicate: (value: SelfT) => boolean,
	): Sender<SelfT> {
		const { panics, audience } = openSender(this);
		const reach = reachOf({ audiences: [audience] });
		return this.#derive<SelfT>({
			pass: filtering({
				panics,
				predicate,
				send: (value) => this.#deliver(Next(value)),
			}),
			reach,
			panics,
		});
	}

	/**
	 * A sender that sends each value to this sender and every target, in
	 * that order: a log and a metrics sink fed by one producer.
	 *
	 * - **A target that refuses has ended for good** (its stream ended), so
	 *   the fan-out drops it. A send is `Ok` while at least one target took
	 *   the value.
	 * - **When the last target goes, the fan-out has ended:** that send and
	 *   every later one are refused with that last target's main `Ending`.
	 * - **Its own `Lifetime`.** Its `done()` and `close()` end only the
	 *   fan-out, and refuse its later sends with that `Ending`; its targets
	 *   go on. It writes to them and owns none.
	 * - **Its `meta.audience()`** sums its live targets', since it describes
	 *   where the fan-out's sends would go: `observers()` is the sum of
	 *   theirs, and its presence stream hears each change with the sum it
	 *   leaves, as main `Presence`s. A dropped target leaves the sum, and the
	 *   stream hears `Left` with the sum left. Once the fan-out ends (its
	 *   last target dropped, or it was closed or done), it counts nobody,
	 *   and its presence stream hears a last `Left({ count: 0 })` if its
	 *   count was above 0, then ends. It also ends once every target's has.
	 *
	 * Its lifetime runs under this sender's panic runtime.
	 *
	 * @template SelfT The type of the values, this sender's and its
	 *   targets' (mini's signature, with `self` as `this`)
	 * @param targets The other targets, main senders
	 * @returns A main sender to every target
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { channel } from "@sekhmet/nun";
	 * import { Done } from "@sekhmet/nun/ending";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const log = channel<string>({ panics });
	 * const metrics = channel<string>({ panics });
	 * const both = log.sender.fanOut([metrics.sender]);
	 *
	 * metrics.sender.done();
	 * assertEquals(both.send("still logged").isOk(), true);
	 * log.sender.done();
	 * assertEquals(both.send("lost").unwrapErr(), Done());
	 * ```
	 */
	fanOut<SelfT = T>(
		this: Sender<SelfT>,
		targets: readonly Sender<SelfT>[],
	): Sender<SelfT> {
		const { panics } = openSender(this);
		// Opened first, so a forged target panics before anything else runs
		const all = [this, ...targets].map((target) => {
			return { target, kernel: openSender(target) };
		});
		const reach = reachOf({
			audiences: all.map(({ kernel }) => kernel.audience),
		});
		return this.#derive<SelfT>({
			pass: fanningOut({ sends: all.map(Sender.#mainSend), reach }),
			reach,
			panics,
		});
	}

	/**
	 * How a fan-out sends to one opened target: a main sender's own
	 * `deliver`, which hands back main values as they are, or, for a mini
	 * sender, its kernel's `send` with the result converted to main.
	 */
	static #mainSend<U>({
		target,
		kernel,
	}: {
		readonly target: Sender<U>;
		readonly kernel: SenderKernel<U>;
	}): (value: U) => Result<void, Ending> {
		if (#deliver in target) {
			const deliver = target.#deliver;
			return (value) => deliver(Next(value));
		}
		const { send } = kernel;
		return (value) => mainResult(send(value));
	}

	/**
	 * A derived main sender: its own view, delivering through `pass`, with
	 * a main audience over its reach.
	 */
	#derive<U>({
		pass,
		reach,
		panics,
	}: {
		readonly pass: Pass<U, Ending>;
		readonly reach: Reach;
		readonly panics: PanicBoundary;
	}): Sender<U> {
		const deliver = derivedDeliver<U, Ending>({
			pass,
			close: () => openSender(view).close(),
			reach,
		});
		const view: Sender<U> = new Sender<U>({
			deliver: (signal) => Result.fromMini(deliver(signal)),
			audience: mainAudience({ census: reach.census, panics }),
			panics,
		});
		return frozen(view);
	}
}

/**
 * A target's send result as main hands it out: a main `Result` whose `Err`
 * is a main `Ending`, whichever form of sender the target is.
 */
function mainResult(
	result: MiniResult<void, MiniEnding>,
): Result<void, Ending> {
	return Result.fromMini(result).mapErr((ending) => Ending.fromMini(ending));
}
