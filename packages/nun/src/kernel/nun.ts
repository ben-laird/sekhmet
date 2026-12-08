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
import { isOk } from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Signal, Terminal } from "@/src/signal/mini/core.ts";
import { isTerminal } from "@/src/signal/mini/predicates.ts";

/**
 * A synchronous sink: it hears each signal as it is delivered.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 */
export type Observer<T, E = never> = (signal: Signal<T, E>) => void;

/** Stops an observer hearing a node. Calling it again does nothing. */
export type Detach = () => void;

/** One observer's place in a node; two observes of the same function are two entries. */
interface Entry<T, E> {
	readonly observer: Observer<T, E>;
}

/**
 * The node. It knows nothing of sending or receiving: it holds observers
 * and delivers to them.
 *
 * - **Trampolined.** A signal delivered while the node is delivering is
 *   queued, not recursed into, so order holds and the stack stays bounded.
 * - **Nothing after a terminal.** The first terminal it takes closes it:
 *   later signals are refused with that terminal. Once the terminal is
 *   delivered, its observers are released, and a late observer hears the
 *   terminal at once.
 * - **Isolated observers.** Each observer runs inside `catchUnwind`, so one
 *   that throws is reported as a panic and detached, and the rest still
 *   hear the signal.
 * - **Detached means deaf.** An observer detached during a delivery hears
 *   nothing more, not even the rest of that delivery.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 */
export class Nun<T, E> {
	readonly #panics: PanicBoundary;
	readonly #entries: Set<Entry<T, E>> = new Set();
	readonly #mailbox: Signal<T, E>[] = [];
	#terminal: Terminal<E> | undefined;
	#terminated = false;
	#delivering = false;

	/**
	 * @param options The boundary each observer runs inside, so one that
	 *   throws is a reported panic
	 */
	constructor({ panics }: { readonly panics: PanicBoundary }) {
		this.#panics = panics;
	}

	/**
	 * Adds an observer. On a node whose terminal was delivered, the observer
	 * hears that terminal at once and holds no place.
	 *
	 * @param observer The observer
	 * @returns Detaches it
	 */
	observe(observer: Observer<T, E>): Detach {
		const terminal = this.#terminal;
		if (this.#terminated && terminal !== undefined) {
			this.#call({ observer, signal: terminal });
			return () => {};
		}
		const entry: Entry<T, E> = { observer };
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
	 * @returns `Ok` if the node took it, or `Err` of the terminal that
	 *   closed the node
	 */
	deliver(signal: Signal<T, E>): Result<void, Terminal<E>> {
		const closedWith = this.#terminal;
		if (closedWith !== undefined) {
			return Err(closedWith);
		}
		if (isTerminal(signal)) {
			this.#terminal = signal;
		}
		this.#mailbox.push(signal);
		if (!this.#delivering) {
			this.#drain();
		}
		return Ok(undefined);
	}

	/**
	 * Whether the node took a terminal.
	 *
	 * @returns Whether it refuses further signals
	 */
	isClosed(): boolean {
		return this.#terminal !== undefined;
	}

	#drain(): void {
		this.#delivering = true;
		try {
			for (
				let signal = this.#mailbox.shift();
				signal !== undefined;
				signal = this.#mailbox.shift()
			) {
				const terminal = isTerminal(signal);
				if (terminal) {
					this.#terminated = true;
				}
				for (const entry of [...this.#entries]) {
					if (
						this.#entries.has(entry) &&
						!this.#call({ observer: entry.observer, signal })
					) {
						this.#entries.delete(entry);
					}
				}
				if (terminal) {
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
		readonly observer: Observer<T, E>;
		readonly signal: Signal<T, E>;
	}): boolean {
		const heard = this.#panics.catchUnwind(() => {
			observer(signal);
		});
		// An observer returns nothing, so its boundary settles before it returns
		return isOk(expectReady(poll(heard), "an observer runs synchronously"));
	}
}
