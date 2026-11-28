/**
 * The {@linkcode Semaphore}: `n` permits, a FIFO-fair wait queue, and each
 * permit held as a `Lifetime`.
 *
 * @module
 */

import type { DispatchSignal, Unsubscribe } from "@sekhmet/dispatch";
import { isolate, union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option";
import { Lifetime } from "@sekhmet/lifetime";
import { type PanicBoundary, panic } from "@sekhmet/panic";
import { resolved, type Vow, vowWithResolver } from "@sekhmet/vow/mini";
import {
	Acquired,
	type Acquisition,
	Cancelled,
} from "./acquisition/main/mod.ts";
import type { Permit } from "./permit.ts";

/** A wait in the queue: handed a permit when it reaches the front. */
interface Waiter<C> {
	readonly grant: (permit: Permit<C>) => void;
}

/**
 * A counting semaphore: `permits` permits, handed out first come, first
 * served. Each permit is a {@linkcode Permit}, a `Lifetime`, so
 * `using permit = …` gives it back when the scope exits, even on a panic.
 *
 * - **FIFO-fair.** A released permit goes straight to the longest waiter,
 *   and `tryAcquire` never takes one while anybody waits, so no waiter is
 *   overtaken.
 * - **Cancellable.** A wait given a `DispatchSignal` leaves the queue when
 *   it dispatches and settles `Cancelled(reason)`; it never hangs.
 * - **Panics.** Waking a waiter runs its continuations on the releaser's
 *   (or the canceller's) stack, where no caller waits for them, so they
 *   run inside `panics.catchUnwind`: a panic there is reported once, and
 *   the release goes on.
 *
 * @template C The cause a permit ends with
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Semaphore } from "@sekhmet/sync";
 * import { wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const semaphore = new Semaphore({
 * 	permits: 1,
 * 	panics: definePanicRuntime(),
 * 	disposeCause: "released",
 * });
 * const first = semaphore.tryAcquire().unwrap();
 * const second = semaphore.acquire();
 * assertEquals(semaphore.waiting(), 1);
 *
 * first.end("released");
 * using permit = (await wait(second)).unwrapAcquired();
 * assertEquals(semaphore.waiting(), 0);
 * ```
 */
export class Semaphore<C> {
	readonly #panics: PanicBoundary;
	readonly #disposeCause: C;
	readonly #queue: Waiter<C>[] = [];
	#available: number;

	/**
	 * A semaphore with `permits` permits, all available.
	 *
	 * @param options How many permits; the panic boundary that waiters'
	 *   continuations and permits' cleanups run in; and the cause `using`
	 *   ends a permit with
	 * @throws `Panic (InvalidPermits)` when `permits` is not a non-negative
	 *   safe integer
	 */
	constructor({
		permits,
		panics,
		disposeCause,
	}: {
		readonly permits: number;
		readonly panics: PanicBoundary;
		readonly disposeCause: C;
	}) {
		if (!Number.isSafeInteger(permits) || permits < 0) {
			panic({
				name: "InvalidPermits",
				message: `a semaphore needs a non-negative whole number of permits, not ${permits}`,
				cause: permits,
			});
		}
		this.#available = permits;
		this.#panics = panics;
		this.#disposeCause = disposeCause;
	}

	/**
	 * How many permits are free right now. It is zero whenever anybody
	 * waits, since a released permit goes straight to the next waiter.
	 *
	 * @returns The number of free permits
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Semaphore } from "@sekhmet/sync";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const semaphore = new Semaphore({
	 * 	permits: 2,
	 * 	panics: definePanicRuntime(),
	 * 	disposeCause: "released",
	 * });
	 * using _permit = semaphore.tryAcquire().unwrap();
	 * assertEquals(semaphore.available(), 1);
	 * ```
	 */
	available(): number {
		return this.#available;
	}

	/**
	 * How many waits are queued.
	 *
	 * @returns The length of the wait queue
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Semaphore } from "@sekhmet/sync";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const semaphore = new Semaphore({
	 * 	permits: 0,
	 * 	panics: definePanicRuntime(),
	 * 	disposeCause: "released",
	 * });
	 * semaphore.acquire();
	 * assertEquals(semaphore.waiting(), 1);
	 * ```
	 */
	waiting(): number {
		return this.#queue.length;
	}

	/**
	 * Takes a permit if one is free and nobody is waiting for it.
	 *
	 * @returns `Some(permit)`, or `None` when every permit is held or a
	 *   waiter is ahead
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Semaphore } from "@sekhmet/sync";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const semaphore = new Semaphore({
	 * 	permits: 1,
	 * 	panics: definePanicRuntime(),
	 * 	disposeCause: "released",
	 * });
	 * using _permit = semaphore.tryAcquire().unwrap();
	 * assertEquals(semaphore.tryAcquire().isNone(), true);
	 * ```
	 */
	tryAcquire(): Option<Permit<C>> {
		if (this.#available === 0 || this.#queue.length > 0) {
			return None();
		}
		this.#available -= 1;
		return Some(this.#permit());
	}

	/**
	 * Waits for a permit, behind every earlier wait. The vow settles at once
	 * when a permit is free (or `signal` has already dispatched), and
	 * otherwise when a release reaches this wait or `signal` dispatches,
	 * whichever comes first.
	 *
	 * @template R The value `signal` carries
	 * @param options An optional `signal` that cancels the wait
	 * @returns A vow of `Acquired(permit)`, or `Cancelled(reason)` with the
	 *   signal's value
	 *
	 * @example
	 * ```ts
	 * import { DispatchController } from "@sekhmet/dispatch";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Semaphore } from "@sekhmet/sync";
	 * import { wait } from "@sekhmet/vow/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const semaphore = new Semaphore({ permits: 0, panics, disposeCause: "released" });
	 * const timeout = new DispatchController<string>({ panics });
	 * const acquiring = semaphore.acquire({ signal: timeout.signal });
	 *
	 * timeout.dispatch("timed out");
	 * assertEquals((await wait(acquiring)).cancelled().unwrap(), "timed out");
	 * assertEquals(semaphore.waiting(), 0);
	 * ```
	 */
	acquire<R = never>({
		signal,
	}: {
		readonly signal?: DispatchSignal<R>;
	} = {}): Vow<Acquisition<C, R>> {
		if (signal !== undefined) {
			const polled = signal.poll();
			if (isolate(polled, "Ready")) {
				return resolved(Cancelled<C, R>(union(polled)));
			}
		}
		if (this.#available > 0 && this.#queue.length === 0) {
			this.#available -= 1;
			return resolved(Acquired<C, R>(this.#permit()));
		}

		const { vow, resolve } = vowWithResolver<Acquisition<C, R>>();
		const settle = (acquisition: Acquisition<C, R>): void => {
			// The waiter's continuations run on the releaser's or canceller's stack
			void this.#panics.catchUnwind(() => resolve(acquisition));
		};
		let stop: Unsubscribe = () => false;
		const waiter: Waiter<C> = {
			grant: (permit) => {
				stop();
				settle(Acquired<C, R>(permit));
			},
		};
		this.#queue.push(waiter);
		if (signal !== undefined) {
			stop = signal.whenDispatched((reason) => {
				const index = this.#queue.indexOf(waiter);
				if (index < 0) {
					return;
				}
				this.#queue.splice(index, 1);
				settle(Cancelled<C, R>(reason));
			});
		}
		return vow;
	}

	/** A new permit, whose last cleanup gives it back. */
	#permit(): Permit<C> {
		const permit = new Lifetime<undefined, C>({
			value: undefined,
			panics: this.#panics,
			disposeCause: this.#disposeCause,
		});
		permit.defer(() => {
			this.#release();
		});
		return permit;
	}

	/** Hands a released permit to the longest waiter, or frees it. */
	#release(): void {
		const next = this.#queue.shift();
		if (next === undefined) {
			this.#available += 1;
			return;
		}
		next.grant(this.#permit());
	}
}
