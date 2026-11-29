/**
 * The {@linkcode Pool}: lifetime `Resource`s started lazily up to a
 * maximum, reused when idle, and lent out as guard `Lifetime`s.
 *
 * @module
 */

import { DispatchSignal } from "@sekhmet/dispatch";
import { isolate, match, union } from "@sekhmet/enum/core/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Lifetime, type Resource } from "@sekhmet/lifetime";
import { type PanicBoundary, panic } from "@sekhmet/panic";
import {
	isPanicked,
	type Outcome,
	unwrap,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { resolved, type Vow, vowWithResolver } from "@sekhmet/vow";
import { type Vow as MiniVow, map, wait } from "@sekhmet/vow/mini";
import { invariant } from "@sekhmet/workflow/invariant";
import {
	Cancelled,
	CheckedOut,
	type Checkout,
	Panicked,
	Refused,
} from "./checkout/main/mod.ts";
import type { Permit } from "./permit.ts";
import { Semaphore } from "./semaphore.ts";

/**
 * A pool of a lifetime {@linkcode Resource}'s values, such as database
 * connections, built on a {@linkcode Semaphore} of `max` permits.
 *
 * - **Lazy, then reused.** A checkout reuses the most recently returned
 *   idle resource, and starts a new one only when none is idle and fewer
 *   than `max` exist. Beyond that it waits, first come, first served.
 * - **Guards.** A checkout settles with a guard, a `Lifetime` holding the
 *   resource: ending it (by `end`, or by `using`) returns the resource to
 *   the pool and wakes the next waiter.
 * - **A start that panics leaks nothing.** Its panic is reported once,
 *   the permit goes back, and the checkout settles `Panicked(payload)`.
 * - **The pool's own lifetime.** `pool.lifetime` owns every resource it
 *   started. Ending it refuses every waiting and later checkout with
 *   `Refused(cause)`, then tears the resources down newest first. Each
 *   resource's outstanding guard is ended first, with the same cause (so
 *   its holder's cleanups on it run, and are awaited), then the resource's
 *   `deinit`. A start still in flight is awaited, then torn down too.
 *
 * @template I The input each resource starts with
 * @template T The type of the pooled resource
 * @template C The cause the pool, its resources and its guards end with
 *
 * @example
 * ```ts
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { Resource } from "@sekhmet/lifetime";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Pool } from "@sekhmet/sync";
 * import { wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const opened: string[] = [];
 * const connection = new Resource<string, { readonly url: string }, string>({
 * 	init: (url) => {
 * 		opened.push(url);
 * 		return { url };
 * 	},
 * 	deinit: () => {},
 * });
 * const pool = new Pool({
 * 	resource: connection,
 * 	input: "db://local",
 * 	max: 2,
 * 	panics: definePanicRuntime(),
 * 	disposeCause: "returned",
 * });
 *
 * for (let i = 0; i < 3; i++) {
 * 	using conn = (await wait(pool.checkout())).expectCheckedOut("the pool is open");
 * 	assertEquals(isSome(conn.value()), true);
 * }
 * assertEquals(opened, ["db://local"]); // one connection, reused
 *
 * await pool.lifetime.end("shutdown").wait();
 * assertEquals((await wait(pool.checkout())).refused().unwrap(), "shutdown");
 * ```
 */
export class Pool<I, T, C> {
	/**
	 * The pool's own lifetime, which owns every resource it started. End it
	 * to shut the pool down, or adopt it into an application's lifetime.
	 *
	 * @example
	 * ```ts
	 * import { isReady } from "@sekhmet/enum/poll/mini";
	 * import { Lifetime, Resource } from "@sekhmet/lifetime";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Pool } from "@sekhmet/sync";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const app = new Lifetime<undefined, string>({ value: undefined, panics });
	 * const pool = new Pool({
	 * 	resource: new Resource<undefined, number, string>({ init: () => 1, deinit: () => {} }),
	 * 	input: undefined,
	 * 	max: 1,
	 * 	panics,
	 * 	disposeCause: "returned",
	 * });
	 * app.adopt({ child: pool.lifetime });
	 *
	 * app.end("shutdown");
	 * assertEquals(isReady(pool.lifetime.ending.poll()), true);
	 * ```
	 */
	readonly lifetime: Lifetime<undefined, C>;

	readonly #panics: PanicBoundary;
	readonly #disposeCause: C;
	readonly #semaphore: Semaphore<C>;
	readonly #start: () => MiniVow<Outcome<Lifetime<T, C>, never, unknown>>;
	readonly #idle: Lifetime<T, C>[] = [];
	#size = 0;

	/**
	 * An empty pool: it starts no resource until the first checkout.
	 *
	 * @param options The resource and the input it starts with; at most how
	 *   many may exist at once; the panic boundary resources start, end and
	 *   wake waiters in; and the cause `using` ends a guard (and the pool's
	 *   lifetime) with
	 * @throws `Panic (InvalidPoolSize)` when `max` is not a positive safe
	 *   integer
	 */
	constructor({
		resource,
		input,
		max,
		panics,
		disposeCause,
	}: {
		readonly resource: Resource<I, T, C>;
		readonly input: I;
		readonly max: number;
		readonly panics: PanicBoundary;
		readonly disposeCause: C;
	}) {
		if (!Number.isSafeInteger(max) || max < 1) {
			panic({
				name: "InvalidPoolSize",
				message: `a pool needs a positive whole number for its max size, not ${max}`,
				cause: max,
			});
		}
		this.#panics = panics;
		this.#disposeCause = disposeCause;
		this.#semaphore = new Semaphore<C>({ permits: max, panics, disposeCause });
		this.#start = () => resource.start({ input, panics, disposeCause });
		this.lifetime = new Lifetime<undefined, C>({
			value: undefined,
			panics,
			disposeCause,
		});
	}

	/**
	 * How many resources exist: idle, checked out, or starting.
	 *
	 * @returns The number of resources the pool holds
	 *
	 * @example
	 * ```ts
	 * import { Resource } from "@sekhmet/lifetime";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Pool } from "@sekhmet/sync";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const pool = new Pool({
	 * 	resource: new Resource<undefined, number, string>({ init: () => 1, deinit: () => {} }),
	 * 	input: undefined,
	 * 	max: 4,
	 * 	panics: definePanicRuntime(),
	 * 	disposeCause: "returned",
	 * });
	 * assertEquals(pool.size(), 0);
	 * pool.checkout();
	 * assertEquals(pool.size(), 1);
	 * ```
	 */
	size(): number {
		return this.#size;
	}

	/**
	 * How many resources are idle, waiting to be reused.
	 *
	 * @returns The number of idle resources
	 *
	 * @example
	 * ```ts
	 * import { unwrap } from "@sekhmet/enum/option/mini";
	 * import { Resource } from "@sekhmet/lifetime";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Pool } from "@sekhmet/sync";
	 * import { value } from "@sekhmet/vow/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const pool = new Pool({
	 * 	resource: new Resource<undefined, number, string>({ init: () => 1, deinit: () => {} }),
	 * 	input: undefined,
	 * 	max: 4,
	 * 	panics: definePanicRuntime(),
	 * 	disposeCause: "returned",
	 * });
	 * const guard = unwrap(value(pool.checkout())).unwrapCheckedOut();
	 * assertEquals(pool.idle(), 0);
	 * guard.end("returned");
	 * assertEquals(pool.idle(), 1);
	 * ```
	 */
	idle(): number {
		return this.#idle.length;
	}

	/**
	 * Checks a resource out, behind every earlier checkout. It settles at
	 * once when a resource is idle (or one can be started synchronously),
	 * and otherwise when one is returned or started, when `signal`
	 * dispatches, or when the pool starts ending, whichever comes first.
	 *
	 * @template R The value `signal` carries
	 * @param options An optional `signal` that cancels the checkout
	 * @returns A vow of `CheckedOut(guard)`; `Cancelled(reason)` with the
	 *   signal's value; `Refused(cause)` with the pool's cause once it has
	 *   started ending; or `Panicked(payload)` when starting a new resource
	 *   panicked
	 *
	 * @example
	 * ```ts
	 * import { DispatchController } from "@sekhmet/dispatch";
	 * import { Resource } from "@sekhmet/lifetime";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Pool } from "@sekhmet/sync";
	 * import { wait } from "@sekhmet/vow/mini";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const panics = definePanicRuntime();
	 * const pool = new Pool({
	 * 	resource: new Resource<undefined, number, string>({ init: () => 1, deinit: () => {} }),
	 * 	input: undefined,
	 * 	max: 1,
	 * 	panics,
	 * 	disposeCause: "returned",
	 * });
	 * using _held = (await wait(pool.checkout())).unwrapCheckedOut();
	 *
	 * const timeout = new DispatchController<string>({ panics });
	 * const waiting = pool.checkout({ signal: timeout.signal });
	 * timeout.dispatch("timed out");
	 * assertEquals((await wait(waiting)).cancelled().unwrap(), "timed out");
	 * ```
	 */
	checkout<R = never>({
		signal,
	}: {
		readonly signal?: DispatchSignal<R>;
	} = {}): Vow<Checkout<T, C, R>> {
		const ending = this.lifetime.ending.poll();
		if (isolate(ending, "Ready")) {
			return resolved(Refused<T, C, R>(union(ending)));
		}
		const refusal = this.lifetime.ending.map((cause) => {
			return Refused<T, C, R>(cause);
		});
		const stop = cancellation({ refusal, signal });

		const { vow, resolve } = vowWithResolver<Checkout<T, C, R>>();
		const settle = (checkout: Checkout<T, C, R>): void => {
			// The checkout's continuations may run on a releaser's or a start's stack
			void this.#panics.catchUnwind(() => resolve(checkout));
		};
		map(this.#semaphore.acquire({ signal: stop }), (acquisition) => {
			match(acquisition)({
				Cancelled: settle,
				Acquired: (permit) => this.#lease({ permit, settle }),
			});
		});
		return vow;
	}

	/** Lends a resource under `permit`: an idle one, or a new one. */
	#lease<R>({
		permit,
		settle,
	}: {
		readonly permit: Permit<C>;
		readonly settle: (checkout: Checkout<T, C, R>) => void;
	}): void {
		const ending = this.lifetime.ending.poll();
		if (isolate(ending, "Ready")) {
			permit.end(union(ending));
			settle(Refused<T, C, R>(union(ending)));
			return;
		}
		const idle = this.#idle.pop();
		if (idle !== undefined) {
			settle(CheckedOut<T, C, R>(this.#guard({ resource: idle, permit })));
			return;
		}
		this.#grow({ permit, settle });
	}

	/**
	 * Starts a new resource under `permit`. The pool's teardown awaits the
	 * start while it is in flight, so a resource started late is still torn
	 * down before the pool has ended.
	 */
	#grow<R>({
		permit,
		settle,
	}: {
		readonly permit: Permit<C>;
		readonly settle: (checkout: Checkout<T, C, R>) => void;
	}): void {
		this.#size += 1;
		const inFlight = vowWithResolver<undefined>();
		const awaiting = this.lifetime.defer(() => wait(inFlight.vow));
		map(this.#start(), (started) => {
			const checkout = this.#adopt<R>({ started, permit });
			match(awaiting)({
				Registered: (unregister) => void unregister(),
				DuringEnd: () => undefined,
				AfterEnd: () => undefined,
			});
			inFlight.resolve(undefined);
			settle(checkout);
		});
	}

	/** Takes a started resource into the pool, or gives its permit back. */
	#adopt<R>({
		started,
		permit,
	}: {
		readonly started: Outcome<Lifetime<T, C>, never, unknown>;
		readonly permit: Permit<C>;
	}): Checkout<T, C, R> {
		if (isPanicked(started)) {
			// Reported by the start's boundary; passed on untouched.
			this.#size -= 1;
			permit.end(this.#disposeCause);
			return Panicked<T, C, R>(unwrapPanicked(started));
		}
		const resource = unwrap(started);
		resource.ended.whenDispatched(() => {
			this.#size -= 1;
		});
		const adoption = this.lifetime.adopt({ child: resource });
		if (!isolate(adoption, "Adopted")) {
			// The pool started ending meanwhile, so the resource was ended at once.
			const cause = expectReady(
				this.lifetime.ending.poll(),
				"a pool refuses a fresh resource only once it is ending",
			);
			permit.end(cause);
			return Refused<T, C, R>(cause);
		}
		return CheckedOut<T, C, R>(this.#guard({ resource, permit }));
	}

	/**
	 * A guard over `resource`, held under `permit`. Ending it returns the
	 * resource first, then the permit, so the next waiter finds it idle; the
	 * resource's own teardown ends it first.
	 */
	#guard({
		resource,
		permit,
	}: {
		readonly resource: Lifetime<T, C>;
		readonly permit: Permit<C>;
	}): Lifetime<T, C> {
		const held = resource.value();
		invariant(isolate(held, "Some"), {
			expectedBehavior: "a pool lends only resources that are alive",
		});
		const guard = new Lifetime<T, C>({
			value: union(held),
			panics: this.#panics,
			disposeCause: this.#disposeCause,
		});
		guard.adopt({ child: permit });
		guard.defer(() => {
			this.#checkin(resource);
		});
		resource.adopt({ child: guard });
		return guard;
	}

	/** Returns `resource` to the idle list, unless the pool is ending. */
	#checkin(resource: Lifetime<T, C>): void {
		if (
			isolate(this.lifetime.phase(), "Alive") &&
			isolate(resource.phase(), "Alive")
		) {
			this.#idle.push(resource);
		}
	}
}

/**
 * What cancels a checkout's wait: the pool's ending, then the caller's
 * signal. The pool's ending wins a tie, so a shutdown is never reported as
 * a cancel.
 */
function cancellation<T, C, R>({
	refusal,
	signal,
}: {
	readonly refusal: DispatchSignal<Checkout<T, C, R>>;
	readonly signal: DispatchSignal<R> | undefined;
}): DispatchSignal<Checkout<T, C, R>> {
	if (signal === undefined) {
		return refusal;
	}
	const cancel = signal.map((reason) => {
		return Cancelled<T, C, R>(reason);
	});
	return DispatchSignal.any([refusal, cancel]);
}
