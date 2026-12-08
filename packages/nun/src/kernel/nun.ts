/**
 * The kernel: the {@linkcode Nun}, one node that holds its observers and
 * delivers signals to them synchronously, in order. Internal: the package
 * never exports it, so users hold only its views.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { isOk, type Outcome } from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { unwrapEnded } from "@/src/signal/mini/unwrap.ts";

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
 * The key of a receiver's way to observe its node. No public module exports
 * it, so only nun's own code reaches a receiver's node: `subscribe` is the
 * one public way in.
 */
export const OBSERVE: unique symbol = Symbol("nun.observe");

/**
 * The key of the end a receiver's close delivers, which the views built
 * over it inherit. No public module exports it, so userland can't hand a
 * view another closer.
 */
export const CLOSED: unique symbol = Symbol("nun.closed");

/** One observer's place in a node; two observes of the same function are two entries. */
interface Entry<T, R> {
	readonly observer: Observer<T, R>;
}

/**
 * The node. It knows nothing of sending or receiving: it holds observers
 * and delivers to them.
 *
 * - **Trampolined.** A signal delivered while the node is delivering is
 *   queued, not recursed into, so order holds and the stack stays bounded.
 * - **Nothing after the end.** The first `Ended` it takes closes it: later
 *   signals are refused with that end's outcome. Once the end is
 *   delivered, its observers are released, and a late observer hears the
 *   end at once.
 * - **Isolated observers.** Each observer runs inside `catchUnwind`, so one
 *   that throws is reported as a panic and detached, and the rest still
 *   hear the signal.
 * - **Detached means deaf.** An observer detached during a delivery hears
 *   nothing more, not even the rest of that delivery.
 *
 * @template T The type of the values
 * @template R The type of the end
 */
export class Nun<T, R> {
	readonly #panics: PanicBoundary;
	readonly #entries: Set<Entry<T, R>> = new Set();
	readonly #mailbox: Signal<T, R>[] = [];
	#end: Signal<T, R> | undefined;
	#ended = false;
	#delivering = false;

	/**
	 * @param options The boundary each observer runs inside, so one that
	 *   throws is a reported panic
	 */
	constructor({ panics }: { readonly panics: PanicBoundary }) {
		this.#panics = panics;
	}

	/**
	 * Adds an observer. On a node whose end was delivered, the observer
	 * hears that end at once and holds no place.
	 *
	 * @param observer The observer
	 * @returns Detaches it
	 */
	observe(observer: Observer<T, R>): Detach {
		const end = this.#end;
		if (this.#ended && end !== undefined) {
			this.#call({ observer, signal: end });
			return () => {};
		}
		const entry: Entry<T, R> = { observer };
		this.#entries.add(entry);
		return () => {
			this.#entries.delete(entry);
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
		this.#mailbox.push(signal);
		if (!this.#delivering) {
			this.#drain();
		}
		return Ok(undefined);
	}

	#drain(): void {
		this.#delivering = true;
		try {
			for (
				let signal = this.#mailbox.shift();
				signal !== undefined;
				signal = this.#mailbox.shift()
			) {
				const ends = isEnded(signal);
				if (ends) {
					this.#ended = true;
				}
				for (const entry of [...this.#entries]) {
					if (
						this.#entries.has(entry) &&
						!this.#call({ observer: entry.observer, signal })
					) {
						this.#entries.delete(entry);
					}
				}
				if (ends) {
					this.#entries.clear();
				}
			}
		} finally {
			this.#delivering = false;
		}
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
