/**
 * Internal: the seals on nun's views. Each receiver, sender and operator's
 * sink holds one box under the registered `sealed` key, and in it the
 * view's intrinsics (its kernel): the node's way to observe, its census and
 * place, the end its close delivers, its tracer. Only this module's
 * sealers open a box, and the package never exports it, so no value a user
 * holds reaches a kernel (#357, nun R32).
 *
 * Every entry point that takes a view opens it here first: a forged value,
 * spread params, a Proxy of a real view or another copy's view panics with
 * `nun/ForeignView` before nun calls anything on it.
 *
 * @module
 */

import type { Option } from "@sekhmet/enum/option/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import type { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	type Sealed,
	type Sealer,
	sealed,
	sealer,
	sealInto,
} from "@sekhmet/primordials/seal";
import { struct } from "@sekhmet/primordials/struct";
import type { Ending } from "@/src/ending/mini/core.ts";
import type { Receiver, ReceiverParams } from "@/src/receiver/mini/core.ts";
import type { Audience, Sender } from "@/src/sender/mini/sender.ts";
import type { Tracer } from "@/src/trace/trace.ts";
import type { Detach, Link, NodeCensus, Place } from "./nun.ts";

// Read once, as the module evaluates, before any caller's code can patch them
const { defineProperty, freeze } = Object;
const { get } = Reflect;

/**
 * A receiver's intrinsics: everything nun reads to subscribe to it, close
 * it, count its audience, find its place or build an operator over it.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export interface ReceiverKernel<T, R> {
	/**
	 * Attaches an observer to the node, with no lifetime of its own, linked
	 * to the node it feeds, if any.
	 */
	readonly observe: (link: Link<T, R>) => Detach;
	/** The node's headcount and its place in the event graph. */
	readonly census: NodeCensus;
	/** Its mini audience, built once, which mini's `audience` hands out. */
	readonly audience: Audience;
	/**
	 * The receiver's own lifetime; ending it, with any cause, closes the
	 * receiver with `by: "receiver"`.
	 */
	readonly lifetime: Lifetime;
	/** The panic runtime its subscriptions and operators run under. */
	readonly panics: PanicBoundary;
	/**
	 * The end closing the receiver delivers, in its end type: `None` when
	 * the receiver ended as it was built, its operator having panicked.
	 */
	readonly closed: Option<R>;
	/**
	 * The tracer its node reports to, which operators built over it
	 * inherit; `undefined` for an untraced node.
	 */
	readonly tracer: Tracer | undefined;
}

/**
 * A sender's intrinsics: what its derived senders send through, and what
 * they count and run under.
 *
 * @template T The type of the values
 */
export interface SenderKernel<T> {
	/** Sends a value through the sender's own `deliver`. */
	readonly send: (value: T) => Result<void, Ending>;
	/** The audience it was built with, which mini's `audience` hands out. */
	readonly audience: Audience;
	/** The panic runtime its derived senders run their callbacks under. */
	readonly panics: PanicBoundary;
	/**
	 * Ends the sender's own lifetime, which its constructor holds: how a
	 * derived sender closes itself, never through a `close` read off it.
	 */
	readonly close: () => void;
}

/** An operator's sink's intrinsics: its audience, and its output's place. */
export interface SinkKernel {
	/** The output's mini audience, which mini's `audience` hands out. */
	readonly audience: Audience;
	/** The output's place in the event graph. */
	readonly place: () => Place;
}

/** A kernel, and the one view it belongs to, so a Proxy or a copy fails. */
interface Held<K> {
	readonly kernel: K;
	readonly view: object | undefined;
}

/** What a receiver's constructor takes: a kernel no user can make. */
const receiverSeeds: Sealer<ReceiverKernel<unknown, unknown>> = sealer();

/** Receivers' boxes, each in the receiver's struct params. */
const receivers: Sealer<Held<ReceiverKernel<unknown, unknown>>> = sealer();

/** The placeholder's sealer, which seals nothing and is never opened. */
const placeholders: Sealer<undefined> = sealer();

/**
 * What a receiver hands `Struct`'s constructor before
 * {@linkcode installReceiver} defines its real slot: frozen, holding a box
 * of nothing that no code opens, so a setter planted on `Object.prototype`
 * for the struct key (Struct assigns its params, so such a setter hears
 * them) only ever hears this, never a receiver's seeds (nun R32).
 */
export const RECEIVER_PLACEHOLDER: ReceiverParams = freeze({
	[sealed]: placeholders.seal(undefined),
});

/** Senders' boxes, each on the sender itself. */
const senders: Sealer<Held<SenderKernel<never>>> = sealer();

/** Operator sinks' boxes, each on the sink itself. */
const sinks: Sealer<Held<SinkKernel>> = sealer();

/** The kinds of view nun builds, as a `nun/ForeignView` names them. */
export type ViewKind = "Receiver" | "Sender" | "OperatorSink";

/**
 * The facts of a `nun/ForeignView` issue: the kinds of view the entry
 * point takes, and the `typeof` of what it was given instead.
 */
interface ForeignViewInfo {
	readonly accepts: readonly ViewKind[];
	readonly given: string;
}

/**
 * Panics with `nun/ForeignView`: `given` is no view nun built, or not that
 * one (spread params, a Proxy, another copy's). It reads only `typeof
 * given`, so nothing on the value runs.
 *
 * @param options The kinds of view the entry point takes, and what it got
 */
export function foreignView({
	accepts,
	given,
}: {
	readonly accepts: readonly ViewKind[];
	readonly given: unknown;
}): never {
	return raiseToPanic(
		issue<ForeignViewInfo>({
			value: { accepts, given: typeof given },
			code: "nun/ForeignView",
			message:
				"Only a view nun built opens its node; this one is forged, spread, a Proxy, or another copy's.",
			hint: "Pass the receiver, sender or operator sink nun handed you, as it is.",
		}),
		{
			message: `expected a ${accepts.join(" or ")} nun built, got a ${typeof given} it didn't`,
		},
	);
}

/** Whether a value can hold keys. */
function isKeyed(value: unknown): value is object {
	return (
		(typeof value === "object" && value !== null) || typeof value === "function"
	);
}

/** What a value holds under `sealed`, read once; `undefined` for a primitive. */
function boxOf(holder: unknown): unknown {
	return isKeyed(holder) ? get(holder, sealed) : undefined;
}

/** The kernel, if the box held one for this very view. */
function kernelFor<K>({
	held,
	view,
}: {
	readonly held: Held<K> | undefined;
	readonly view: unknown;
}): K | undefined {
	return held !== undefined && held.view === view ? held.kernel : undefined;
}

/**
 * A receiver's constructor params: its kernel, sealed so that only nun's
 * own code makes one.
 *
 * @param kernel The receiver's intrinsics
 * @returns The params to construct it with
 */
export function receiverParams<T, R>(
	kernel: ReceiverKernel<T, R>,
): ReceiverParams {
	return freeze({ [sealed]: receiverSeeds.seal(kernel) });
}

/**
 * Seals a new receiver's kernel into its struct params, for good: a fresh,
 * frozen object holding one box, under a struct key that can't be written,
 * so no holder rebinds a shared receiver. Panics with `nun/ForeignView`
 * when `params` isn't what {@linkcode receiverParams} made.
 *
 * @param options The receiver being built, and the params it was given
 */
export function installReceiver({
	view,
	params,
}: {
	readonly view: object;
	readonly params: unknown;
}): void {
	const kernel = receiverSeeds.unseal(boxOf(params));
	if (kernel === undefined) {
		foreignView({ accepts: ["Receiver"], given: params });
	}
	const slot = {};
	sealInto({ target: slot, box: receivers.seal(freeze({ kernel, view })) });
	defineProperty(view, struct, {
		value: freeze(slot),
		writable: false,
		enumerable: true,
		configurable: false,
	});
}

/**
 * A receiver's kernel, if `view` is a receiver nun built.
 *
 * @param view Any value
 * @returns Its kernel, or `undefined`
 */
export function tryReceiver(
	view: unknown,
): ReceiverKernel<unknown, unknown> | undefined {
	const params = isKeyed(view) ? get(view, struct) : undefined;
	return kernelFor({ held: receivers.unseal(boxOf(params)), view });
}

/**
 * A receiver's kernel, or a `nun/ForeignView` panic.
 *
 * @param view The receiver a caller passed
 * @returns Its kernel
 */
export function openReceiver<T, R>(view: Receiver<T, R>): ReceiverKernel<T, R> {
	const kernel = tryReceiver(view);
	if (kernel === undefined) {
		return foreignView({ accepts: ["Receiver"], given: view });
	}
	return receiverKernelOf({ kernel, view });
}

/**
 * The kernel of a receiver of `T` and `R`. Its box was sealed by its own
 * constructor from params built for those types, which a sealer, one per
 * kind of view rather than per type, can't carry: this is the one place
 * nun asserts it.
 */
function receiverKernelOf<T, R>({
	kernel,
}: {
	readonly kernel: ReceiverKernel<unknown, unknown>;
	readonly view: Receiver<T, R>;
}): ReceiverKernel<T, R> {
	return kernel as ReceiverKernel<T, R>;
}

/**
 * Seals a new sender's kernel onto it, for good.
 *
 * @param options The sender being built, and its kernel
 */
export function sealSender<T>({
	view,
	kernel,
}: {
	readonly view: Sender<T>;
	readonly kernel: SenderKernel<T>;
}): void {
	sealInto({ target: view, box: senders.seal(freeze({ kernel, view })) });
}

/**
 * Freezes a view nun built and hands it back with its own type
 * (`Object.freeze` types its result `Readonly`, which drops a class's
 * private brands), so no holder of a shared view plants a property that
 * nun or another holder would call.
 *
 * @param view A view nun just built
 * @returns The same view, frozen
 */
export function frozen<V extends object>(view: V): V {
	freeze(view);
	return view;
}

/**
 * A sender's kernel, if `view` is a sender nun built.
 *
 * @param view Any value
 * @returns Its kernel, or `undefined`
 */
export function trySender(view: unknown): SenderKernel<never> | undefined {
	return kernelFor({ held: senders.unseal(boxOf(view)), view });
}

/**
 * A sender's kernel, or a `nun/ForeignView` panic.
 *
 * @param view The sender a caller passed
 * @returns Its kernel
 */
export function openSender<T>(view: Sender<T>): SenderKernel<T> {
	const kernel = trySender(view);
	if (kernel === undefined) {
		return foreignView({ accepts: ["Sender"], given: view });
	}
	return senderKernelOf({ kernel, view });
}

/**
 * The kernel of a sender of `T`, sealed by its own constructor; as with
 * {@linkcode receiverKernelOf}, the one place nun asserts its type.
 */
function senderKernelOf<T>({
	kernel,
}: {
	readonly kernel: SenderKernel<never>;
	readonly view: Sender<T>;
}): SenderKernel<T> {
	return kernel as SenderKernel<T>;
}

/**
 * A box for a sink not built yet: build the sink around `box`, freeze it,
 * then `bind` it, once, so the box opens for that sink alone.
 */
export interface PendingSink {
	/** The box to put under the sink's `sealed` key. */
	readonly box: Sealed;
	/** Ties the box to the sink built around it. */
	readonly bind: (sink: object) => void;
}

/**
 * Seals a sink's kernel, for a sink built around the box.
 *
 * @param kernel The sink's intrinsics
 * @returns The box, and how to bind it to the sink
 */
export function pendingSink(kernel: SinkKernel): PendingSink {
	const held: { kernel: SinkKernel; view: object | undefined } = {
		kernel,
		view: undefined,
	};
	return {
		box: sinks.seal(held),
		bind: (sink) => {
			held.view = sink;
			freeze(held);
		},
	};
}

/**
 * An operator's sink's kernel, if `view` is a sink nun built.
 *
 * @param view Any value
 * @returns Its kernel, or `undefined`
 */
export function trySink(view: unknown): SinkKernel | undefined {
	return kernelFor({ held: sinks.unseal(boxOf(view)), view });
}
