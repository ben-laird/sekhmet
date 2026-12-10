/**
 * A sketch of #336's `Lifetime<T>`: one cleanup per lifetime, no cause, no
 * `defer`. Children (created or adopted) are the only way to stack cleanups.
 *
 * It answers the two open questions with proposals, not decisions:
 *
 * 1. Children: `parent.child({ value, cleanup? })` and `parent.adopt(child)`.
 *    `fromParent` goes with the cause, so `adopt` takes the child alone.
 * 2. `EndReport` is `Outcome<void>`: `Ok` when every cleanup ran clean,
 *    `Panicked(panic)` otherwise, one panic, or several as one
 *    `lifetime/CleanupsFailed` (what `using` already throws). A cleanup that
 *    throws is a panic, and legacy.md retires a panic held in a `Result`'s
 *    `Err`, which is what `Result<C, EndFailure<C>>` does today.
 *
 * 3. `childFrom(build)` (owner, 2026-12-10) builds a child from the
 *    parent's value: `(value) => ({ value, cleanup? })`. It may read the value
 *    until the parent's own cleanup starts, Ending included (a child made
 *    while ending is ended at once, so its use finishes first), and returns
 *    `None` after. `value()`/`with` stay Alive-only.
 *
 * A lifetime of a lifetime (`Lifetime<Lifetime<U>>`) has two readings, by
 * which one owns the other; see the last tests:
 *
 * - Borrow: the outer is the inner's child, so the inner outlives it and its
 *   value never goes stale (Rust's `&'a &'b T` with `'b: 'a`).
 * - Box: the inner is the outer's child. Teardown order is right, but the
 *   inner can end early and leave the outer holding a dead lifetime, until
 *   `endWhen(inner.ending)` ties the outer's end to it (the flatten).
 *
 * Resource combinators (#338) are sketched at the end. A resource's `init`
 * acquires into a `setup` lifetime (`setup.acquire({ resource, input })`,
 * a `Vow<Outcome<U>>`: a failure never ends the lifetime), so
 * combinators are ordinary resources: `andThen` (bind, with an optional
 * shared `Ledger` for its counts), concurrent `zip` and `all`, and `map`. The tree releases what
 * was acquired, in reverse, and on failure too.
 *
 * Stand-ins to keep it short: `Phase` and `Adoption` are string unions here
 * (they stay enums), and there's no `value()`/`with`, or main/mini.
 *
 * A prototype for #336 and #338, kept on its branch: never to merge.
 */

import { DispatchController, type DispatchSignal } from "@sekhmet/dispatch";
import { None, type Option, Some } from "@sekhmet/enum/option";
import { issue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import * as miniVow from "@sekhmet/vow/mini";
import { assert, assertEquals } from "@std/assert";

// ── The model ───────────────────────────────────────────────────────────────

/** A lifetime's one teardown: written next to its value, so it takes nothing. */
type Cleanup = () => void | PromiseLike<void>;

/** `Ok` if every cleanup ran clean; else one panic (several, combined). */
type EndReport = Outcome<void>;

/** Stand-in for the `Phase` enum: `Ending` no longer carries a cause. */
type Phase<T> =
	| { readonly kind: "Alive"; readonly value: T }
	| { readonly kind: "Ending" }
	| { readonly kind: "Ended"; readonly report: EndReport };
// {}

/** Stand-in for the `Adoption` enum: unchanged from today. */
type Adoption =
	| "Adopted"
	| "AlreadyOwned"
	| "WouldCycle"
	| "ChildEnded"
	| "ParentEnded";
// {}

/** One slot on the teardown stack: it runs and yields the panics it caught. */
interface Entry {
	readonly run: () => Vow<readonly unknown[]>;
}

/** Where a child sits in its owner, so it can leave when it ends early. */
interface OwnerLink {
	readonly owner: Lifetime<unknown>;
	readonly leave: () => void;
}

const CLEANUPS_FAILED = "lifetime/CleanupsFailed";
const OUTCOMES_PANICKED = "panic/OutcomesPanicked";

function resolved<T>(value: T): Vow<T> {
	return new Vow<T>((resolve) => {
		resolve(value);
	});
}

/** Several panics as one: the panic alone, or one `CleanupsFailed`. */
function combine(panics: readonly [unknown, ...unknown[]]): unknown {
	const [first, ...rest] = panics;
	if (rest.length === 0) {
		return first;
	}
	return issue({
		code: CLEANUPS_FAILED,
		message: "several cleanups failed",
		value: { panics },
	}).toPanic();
}

function reportOf({
	panics,
}: {
	readonly panics: readonly unknown[];
}): EndReport {
	const [first, ...rest] = panics;
	if (first === undefined && rest.length === 0) {
		return Ok(undefined);
	}
	return Panicked(combine([first, ...rest]));
}

class Lifetime<T = void> {
	readonly ending: DispatchSignal<void>;
	readonly ended: DispatchSignal<EndReport>;

	readonly #panics: PanicRuntime;
	readonly #stack: Entry[] = [];
	readonly #endingController: DispatchController<void>;
	readonly #endedController: DispatchController<EndReport>;
	#phase: Phase<T>;
	#owner: OwnerLink | undefined;
	/** The value `childFrom` may read: `None` once the own cleanup starts. */
	#lent: Option<T>;

	/**
	 * A root lifetime holding `value`. Its `cleanup`, if any, sits at the
	 * bottom of its stack, so it runs after every child: reverse acquisition
	 * order. A lifetime with no cleanup is a scope that only holds children.
	 */
	constructor({
		value,
		cleanup,
		panics,
	}: {
		readonly value: T;
		readonly cleanup?: Cleanup;
		readonly panics: PanicRuntime;
	}) {
		this.#phase = { kind: "Alive", value };
		this.#lent = Some(value);
		this.#panics = panics;
		this.#endingController = new DispatchController<void>({ panics });
		this.#endedController = new DispatchController<EndReport>({ panics });
		this.ending = this.#endingController.signal;
		this.ended = this.#endedController.signal;
		if (cleanup !== undefined) {
			this.#stack.push({
				run: () => {
					this.#lent = None();
					return panics.catchUnwind(cleanup).map((outcome) => {
						if (outcome.isPanicked()) {
							return [outcome.unwrapPanicked()];
						}
						return [];
					});
				},
			});
		}
	}

	phase(): Phase<T> {
		return this.#phase;
	}

	/** `new Lifetime` with this one's panic runtime, plus `adopt`. */
	child<U>(options: {
		readonly value: U;
		readonly cleanup?: Cleanup;
	}): Lifetime<U> {
		return this.#adoptNew(options);
	}

	/**
	 * A child built from this lifetime's value, with the cleanup made beside
	 * it. `None` once this lifetime's own cleanup has started, and then
	 * `build` isn't called, so nothing is acquired.
	 */
	childFrom<U>(
		build: (value: T) => {
			readonly value: U;
			readonly cleanup?: Cleanup;
		},
	): Option<Lifetime<U>> {
		return this.#lent.map((value) => {
			return this.#adoptNew(build(value));
		});
	}

	#adoptNew<U>({
		value,
		cleanup,
	}: {
		readonly value: U;
		readonly cleanup?: Cleanup;
	}): Lifetime<U> {
		const child = new Lifetime<U>({
			value,
			panics: this.#panics,
			...(cleanup === undefined ? {} : { cleanup }),
		});
		this.adopt(child);
		return child;
	}

	/**
	 * Puts a root lifetime on this one's stack: this lifetime's end ends it.
	 * One parameter now that `fromParent` is gone, so it's positional.
	 */
	adopt<U>(child: Lifetime<U>): Adoption {
		if (child.#owner !== undefined) {
			return "AlreadyOwned";
		}
		if (this.#ownedBy(child)) {
			return "WouldCycle";
		}
		if (child.#phase.kind !== "Alive") {
			return "ChildEnded";
		}
		if (this.#phase.kind !== "Alive") {
			// Born dead: ended at once. An Ending parent's teardown pops it next.
			const report = child.end().toVow();
			if (this.#phase.kind === "Ending") {
				this.#stack.push({ run: () => report.map(panicsIn) });
			}
			return "ParentEnded";
		}
		let endedEarly = false;
		const entry: Entry = {
			run: () => {
				if (endedEarly) {
					// Its report belongs to whoever ended it; just wait for it.
					return child.ended.toVow().map(() => []);
				}
				return child.end().toVow().map(panicsIn);
			},
		};
		this.#stack.push(entry);
		child.#owner = {
			owner: this,
			leave: () => {
				endedEarly = true;
				child.ended.whenDispatched(() => {
					const index = this.#stack.indexOf(entry);
					if (index !== -1) {
						this.#stack.splice(index, 1);
					}
				});
			},
		};
		return "Adopted";
	}

	/** Whether `candidate` is this lifetime or one of its owners. */
	#ownedBy(candidate: Lifetime<unknown>): boolean {
		if (candidate === this) {
			return true;
		}
		const link = this.#owner;
		if (link === undefined) {
			return false;
		}
		return link.owner.#ownedBy(candidate);
	}

	/** Ends it: no cause. A second call gets the first end's report. */
	end(): DispatchSignal<EndReport> {
		if (this.#phase.kind !== "Alive") {
			return this.ended;
		}
		this.#phase = { kind: "Ending" };
		const owner = this.#owner;
		this.#owner = undefined;
		owner?.leave();
		this.#endingController.dispatch();
		// biome-ignore lint/suspicious/useIterableCallbackReturn: Vow.map is allowed to return void
		this.#drain([]).map((panics) => {
			this.#lent = None();
			const report = reportOf({ panics });
			this.#phase = { kind: "Ended", report };
			this.#endedController.dispatch(report);
		});
		return this.ended;
	}

	/**
	 * Ends this lifetime when `signal` dispatches; its value is ignored, since
	 * there's no cause to carry. Returns the unlink.
	 */
	endWhen(signal: DispatchSignal<unknown>): () => boolean {
		return signal.whenDispatched(() => {
			this.end();
		});
	}

	/**
	 * Starts `resource` and adopts its lifetime into this one, handing back its
	 * value, or why not. A failure never ends this lifetime: only `end()` and
	 * `using` do. Acquiring into an ended lifetime ends the new one at once
	 * (adoption's `ParentEnded`), and reports that as a panic.
	 */
	acquire<J, U>({
		resource,
		input,
	}: {
		readonly resource: Resource<J, U>;
		readonly input: J;
	}): Vow<Outcome<U>> {
		return resource.start(input).map((outcome): Outcome<U> => {
			if (outcome.isPanicked()) {
				return Panicked(outcome.unwrapPanicked());
			}
			const child = outcome.unwrap();
			this.adopt(child);
			const phase = child.phase();
			if (phase.kind !== "Alive") {
				return Panicked(
					issue({
						code: "lifetime/AcquiredIntoEnded",
						message: "acquired into a lifetime that had ended",
						value: undefined,
					}).toPanic(),
				);
			}
			return Ok(phase.value);
		});
	}

	/** Pops until empty, so a child adopted while ending still runs. */
	#drain(caught: readonly unknown[]): Vow<readonly unknown[]> {
		const entry = this.#stack.pop();
		if (entry === undefined) {
			return resolved(caught);
		}
		return entry.run().andThen((more) => {
			return this.#drain([...caught, ...more]);
		});
	}

	[Symbol.dispose](): void {
		const report = this.end().poll();
		if (!report.isReady()) {
			throw issue({
				code: "lifetime/AsyncCleanupUnderUsing",
				message: "a cleanup is async; use await using",
				value: undefined,
			}).toPanic();
		}
		const outcome = report.expectReady("checked above");
		if (outcome.isPanicked()) {
			throw outcome.unwrapPanicked();
		}
	}

	async [Symbol.asyncDispose](): Promise<void> {
		const outcome = await this.end().wait();
		if (outcome.isPanicked()) {
			throw outcome.unwrapPanicked();
		}
	}
}

function panicsIn(report: EndReport): readonly unknown[] {
	if (report.isPanicked()) {
		return [report.unwrapPanicked()];
	}
	return [];
}

// ── Resources and their combinators (#338) ─────────────────────────────────

// Would live in `@sekhmet/panic/outcome` (owner, 2026-12-10), next to
// `catchUnwind`, which already hands out a `Vow<Outcome<T>>`. Self-first, as
// a mini function; main would make them methods. They ship with #336.

/** Chains a fallible step after a fallible vow: a `Panicked` passes through. */
function chainOutcome<A, B>(
	self: Vow<Outcome<A>>,
	next: (value: A) => Vow<Outcome<B>>,
): Vow<Outcome<B>> {
	return self.andThen((outcome) => {
		if (outcome.isPanicked()) {
			return resolved<Outcome<B>>(Panicked(outcome.unwrapPanicked()));
		}
		return next(outcome.unwrap());
	});
}

/**
 * Waits for every vow, then every value, or every panic as one: the panic
 * alone, or several as one `panic/OutcomesPanicked` holding them in order.
 */
function allOutcomes<T>(vows: readonly Vow<Outcome<T>>[]): Vow<Outcome<T[]>> {
	return Vow.fromMini(miniVow.all(vows)).map((outcomes): Outcome<T[]> => {
		const values: T[] = [];
		const failures: unknown[] = [];
		for (const outcome of outcomes) {
			if (outcome.isPanicked()) {
				failures.push(outcome.unwrapPanicked());
			} else {
				values.push(outcome.unwrap());
			}
		}
		const [failure, ...more] = failures;
		if (failure === undefined && more.length === 0) {
			return Ok(values);
		}
		if (more.length === 0) {
			return Panicked(failure);
		}
		return Panicked(
			issue({
				code: OUTCOMES_PANICKED,
				message: "several outcomes panicked",
				value: { panics: failures },
			}).toPanic(),
		);
	});
}

/** The panics among `outcomes`, at least one: call it only when one failed. */
function panickedIn(
	outcomes: readonly Outcome<unknown>[],
): [unknown, ...unknown[]] {
	const [failure, ...more] = outcomes
		.filter((outcome) => outcome.isPanicked())
		.map((outcome) => outcome.unwrapPanicked());
	// {}
	return [failure, ...more];
}

/** What a ledger has seen, as plain data. */
interface LedgerStats {
	/** Successful `init`s */
	readonly inits: number;
	/** `deinit`s run, clean or not */
	readonly deinits: number;
	/** `inits - deinits`: held right now */
	readonly outstanding: number;
	/** The most held at once */
	readonly peak: number;
	/** `init`s that panicked (nothing to release) */
	readonly failedInits: number;
	/** `deinit`s that panicked (still counted as released) */
	readonly failedDeinits: number;
	/** How long values were held, from `init` to `deinit`; needs a clock */
	readonly held: Option<{ readonly total: number; readonly longest: number }>;
}

/** Called when a held value is released, with whether its `deinit` panicked. */
type Release = (released: { readonly failed: boolean }) => void;

/**
 * Where acquisitions and releases are counted. It outlives the recipes that
 * report to it, so recipes built on every run (inside `andThen`) still add up
 * in one place; a pool can be one. The clock is passed in, never read from
 * the environment: without one, `held` is `None`.
 */
class Ledger {
	readonly #clock: Option<() => number>;
	#inits = 0;
	#deinits = 0;
	#peak = 0;
	#failedInits = 0;
	#failedDeinits = 0;
	#heldTotal = 0;
	#heldLongest = 0;

	constructor({ clock }: { readonly clock?: () => number } = {}) {
		this.#clock = clock === undefined ? None() : Some(clock);
	}

	/** Held right now. */
	outstanding(): number {
		return this.#inits - this.#deinits;
	}

	/** A snapshot; later records don't change it. */
	stats(): LedgerStats {
		return {
			inits: this.#inits,
			deinits: this.#deinits,
			outstanding: this.outstanding(),
			peak: this.#peak,
			failedInits: this.#failedInits,
			failedDeinits: this.#failedDeinits,
			held: this.#clock.map(() => ({
				total: this.#heldTotal,
				longest: this.#heldLongest,
			})),
		};
	}

	/** For `Resource`: records a successful `init`, returning its release. */
	recordInit(): Release {
		this.#inits += 1;
		this.#peak = Math.max(this.#peak, this.outstanding());
		const since = this.#clock.map((now) => now());
		return ({ failed }) => {
			this.#deinits += 1;
			if (failed) {
				this.#failedDeinits += 1;
			}
			const heldFor = this.#clock
				.zip(since)
				.map(([now, start]) => now() - start);
			if (heldFor.isSome()) {
				const held = heldFor.unwrap();
				this.#heldTotal += held;
				this.#heldLongest = Math.max(this.#heldLongest, held);
			}
		};
	}

	/** For `Resource`: records an `init` that panicked. */
	recordFailedInit(): void {
		this.#failedInits += 1;
	}
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
	return (
		(typeof value === "object" || typeof value === "function") &&
		value !== null &&
		"then" in value &&
		typeof value.then === "function"
	);
}

/** `cleanup`, reporting to `release` once it has run, and whether it panicked. */
function observed({
	cleanup,
	release,
}: {
	readonly cleanup: Cleanup;
	readonly release: Release;
}): Cleanup {
	return () => {
		let result: void | PromiseLike<void>;
		try {
			result = cleanup();
		} catch (thrown) {
			release({ failed: true });
			throw thrown;
		}
		if (!isPromiseLike(result)) {
			release({ failed: false });
			return;
		}
		return Promise.resolve(result).then(
			() => release({ failed: false }),
			(reason: unknown) => {
				release({ failed: true });
				throw reason;
			},
		);
	};
}

/**
 * What `init` may return: the value, a promise of it, or a `Vow` of its
 * `Outcome` (what `acquire` and `catchUnwind` hand back), so a composite of
 * sync parts settles at once and a failed part fails `init`.
 */
type Init<I, T> = (
	input: I,
	setup: Lifetime,
) => T | PromiseLike<T> | Vow<Outcome<T>>;

/**
 * A recipe for a lifetime: `init` acquires, into `setup` too, and `deinit`
 * (optional) releases the value. The started lifetime releases `deinit`
 * first, then whatever `init` acquired into `setup`, in reverse. If `init`
 * fails, `start` ends `setup`, releasing what it acquired, and settles
 * `Panicked`.
 * Combinators are ordinary resources built on that; nothing runs until
 * `start`. Every resource counts into its ledger, its own unless given one.
 */
class Resource<I, T> {
	readonly #init: Init<I, T>;
	readonly #deinit: Option<(value: T) => void | PromiseLike<void>>;
	readonly #panics: PanicRuntime;
	readonly #ledger: Ledger;

	constructor({
		init,
		deinit,
		panics,
		ledger = new Ledger(),
	}: {
		readonly init: Init<I, T>;
		readonly deinit?: (value: T) => void | PromiseLike<void>;
		readonly panics: PanicRuntime;
		readonly ledger?: Ledger;
	}) {
		this.#init = init;
		this.#deinit = deinit === undefined ? None() : Some(deinit);
		this.#panics = panics;
		this.#ledger = ledger;
	}

	/** Acquisitions not yet released, read from its ledger. */
	outstanding(): number {
		return this.#ledger.outstanding();
	}

	start(input: I): Vow<Outcome<Lifetime<T>>> {
		const panics = this.#panics;
		const ledger = this.#ledger;
		const setup = new Lifetime({ value: undefined, panics });
		return new Vow<Outcome<Lifetime<T>>>((resolve) => {
			const settle = (outcome: Outcome<T>): void => {
				if (!outcome.isPanicked()) {
					resolve(Ok(this.#held({ value: outcome.unwrap(), setup })));
					return;
				}
				ledger.recordFailedInit();
				const failure = outcome.unwrapPanicked();
				const tornDown = setup.end().toVow();
				// biome-ignore lint/suspicious/useIterableCallbackReturn: Vow.map is allowed to return void
				tornDown.map((report) => {
					resolve(Panicked(combine([failure, ...panicsIn(report)])));
				});
			};
			const initializing = panics.catchUnwind(() => this.#init(input, setup));
			// biome-ignore lint/suspicious/useIterableCallbackReturn: Vow.map is allowed to return void
			initializing.map((outcome) => {
				if (outcome.isPanicked()) {
					settle(Panicked(outcome.unwrapPanicked()));
					return;
				}
				const returned = outcome.unwrap();
				if (returned instanceof Vow) {
					returned.map(settle);
					return;
				}
				settle(Ok(returned));
			});
		});
	}

	/** The started lifetime: `deinit` (observed by the ledger), then `setup`. */
	#held({
		value,
		setup,
	}: {
		readonly value: T;
		readonly setup: Lifetime;
	}): Lifetime<T> {
		const panics = this.#panics;
		const release = this.#ledger.recordInit();
		if (this.#deinit.isNone()) {
			const lifetime = new Lifetime({
				value,
				cleanup: () => release({ failed: false }),
				panics,
			});
			lifetime.adopt(setup);
			return lifetime;
		}
		const deinit = this.#deinit.unwrap();
		const lifetime = new Lifetime({ value, panics });
		lifetime.adopt(setup);
		lifetime.child({
			value: undefined,
			cleanup: observed({ cleanup: () => deinit(value), release }),
		});
		return lifetime;
	}

	/**
	 * Acquires this one, then the recipe `next` picks from its value: bind
	 * (cats-effect's `flatMap`). Its value is that recipe's; it releases it,
	 * then this one. A recipe built inside `next` is new on every run, so give
	 * it a shared `ledger` to read its tally.
	 */
	andThen<U>(next: (value: T) => Resource<void, U>): Resource<I, U> {
		const panics = this.#panics;
		return new Resource<I, U>({
			panics,
			init: (input, setup) => {
				const first = setup.acquire({ resource: this, input });
				return chainOutcome(first, (value) => {
					const picked = panics.catchUnwind(() => next(value));
					return chainOutcome(picked, (resource) => {
						return setup.acquire({ resource, input: undefined });
					});
				});
			},
		});
	}

	/**
	 * Acquires this one and `other` at once, from the same input. If either
	 * fails, `setup` ends and releases the other once it arrives.
	 */
	zip<U>(other: Resource<I, U>): Resource<I, [T, U]> {
		return new Resource<I, [T, U]>({
			panics: this.#panics,
			init: (input, setup) => {
				const first = setup.acquire({ resource: this, input });
				const second = setup.acquire({ resource: other, input });
				return first.zip(second).map(([a, b]): Outcome<[T, U]> => {
					if (a.isPanicked() || b.isPanicked()) {
						return Panicked(combine(panickedIn([a, b])));
					}
					return Ok([a.unwrap(), b.unwrap()]);
				});
			},
		});
	}

	/** `zip` for any number of one type, like `Vow.all`. */
	static all<I, T>(
		resources: readonly [Resource<I, T>, ...Resource<I, T>[]],
	): Resource<I, T[]> {
		return new Resource<I, T[]>({
			panics: resources[0].#panics,
			init: (input, setup) => {
				const acquiring = resources.map((resource) => {
					return setup.acquire({ resource, input });
				});
				return allOutcomes(acquiring);
			},
		});
	}

	/** Changes the value handed out; release still gets the original. */
	map<U>(mapping: (value: T) => U): Resource<I, U> {
		const panics = this.#panics;
		return new Resource<I, U>({
			panics,
			init: (input, setup) => {
				const acquired = setup.acquire({ resource: this, input });
				return chainOutcome(acquired, (value) => {
					return panics.catchUnwind(() => mapping(value));
				});
			},
		});
	}
}

// ── The spec ────────────────────────────────────────────────────────────────

function quietRuntime(): PanicRuntime {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return panics;
}

Deno.test("a lifetime runs its one cleanup when it ends", () => {
	// Given: a lifetime that closes a connection
	const closed: string[] = [];
	const lifetime = new Lifetime({
		value: "conn",
		cleanup: () => {
			closed.push("conn");
		},
		panics: quietRuntime(),
	});

	// When: it ends, with no cause
	const report = lifetime.end().poll();

	// Then: the cleanup ran and the report is Ok
	assertEquals(closed, ["conn"], "the cleanup should have run once");

	assert(
		report.expectReady("sync teardown").isOk(),
		"a clean end should report Ok",
	);
});

Deno.test("children release before their parent, in reverse order", () => {
	// Given: a pool with two connections, created as children
	const order: string[] = [];
	const pool = new Lifetime({
		value: "pool",
		cleanup: () => {
			order.push("pool");
		},
		panics: quietRuntime(),
	});
	pool.child({ value: "a", cleanup: () => void order.push("a") });
	pool.child({ value: "b", cleanup: () => void order.push("b") });

	// When: the pool ends
	pool.end();

	// Then: the last child acquired releases first, the pool's own cleanup last
	assertEquals(order, ["b", "a", "pool"], "teardown should be LIFO");
});

Deno.test("a child that ends early leaves its parent", () => {
	// Given: an app with a request child
	const order: string[] = [];
	const app = new Lifetime({ value: undefined, panics: quietRuntime() });
	const request = app.child({
		value: "/",
		cleanup: () => void order.push("request"),
	});

	// When: the request ends on its own, then the app ends
	request.end();
	app.end();

	// Then: the request's cleanup ran once, and the app ended clean
	assertEquals(order, ["request"], "an early end should not run twice");

	assertEquals(app.phase().kind, "Ended", "the app should have ended");
});

Deno.test("adopt refuses what it can't own", () => {
	// Given: a parent and a child it adopts
	const panics = quietRuntime();
	const parent = new Lifetime({ value: undefined, panics });
	const child = new Lifetime({ value: undefined, panics });
	parent.adopt(child);

	// When: adopting it again, adopting the parent into the child, and an
	// ended lifetime
	const ended = new Lifetime({ value: undefined, panics });
	ended.end();

	// Then: each says why not
	assertEquals(parent.adopt(child), "AlreadyOwned", "owned once");

	assertEquals(child.adopt(parent), "WouldCycle", "no cycles");

	assertEquals(parent.adopt(ended), "ChildEnded", "no ended children");
});

Deno.test("a child adopted into an ended parent ends at once", () => {
	// Given: an ended parent
	const panics = quietRuntime();
	const parent = new Lifetime({ value: undefined, panics });
	parent.end();
	const child = new Lifetime({ value: undefined, panics });

	// When: it adopts a live child
	const adoption = parent.adopt(child);

	// Then: the child is ended, not orphaned
	assertEquals(adoption, "ParentEnded", "it should say why");

	assertEquals(child.phase().kind, "Ended", "the child should have ended");
});

Deno.test("one failed cleanup is the report's panic", () => {
	// Given: a lifetime whose cleanup throws
	const lifetime = new Lifetime({
		value: undefined,
		cleanup: () => {
			throw new Error("socket already closed");
		},
		panics: quietRuntime(),
	});

	// When: it ends
	const report = lifetime.end().poll().expectReady("sync teardown");

	// Then: the report is Panicked with that throw (wrapped as a Panic)
	const payload = report.unwrapPanicked();

	assert(payload instanceof Panic, "the payload should be a Panic");

	assert(payload.cause instanceof Error, "its cause should be the throw");
});

Deno.test("several failed cleanups are one CleanupsFailed panic", () => {
	// Given: a parent and a child whose cleanups both throw
	const boom = (): never => {
		throw new Error("boom");
	};
	const parent = new Lifetime({
		value: undefined,
		cleanup: boom,
		panics: quietRuntime(),
	});
	parent.child({ value: undefined, cleanup: boom });

	// When: the parent ends
	const payload = parent
		.end()
		.poll()
		.expectReady("sync teardown")
		.unwrapPanicked();

	// Then: both panics, in the order they ran, sit in one issue
	assert(payload instanceof Panic, "the payload should be a Panic");

	assertEquals(
		payload.name,
		`Panic (${CLEANUPS_FAILED})`,
		"named after the issue",
	);
});

Deno.test("using works on a plain lifetime", () => {
	// Given: a flag the cleanup sets
	let released = false;

	// When: a plain lifetime leaves its scope
	{
		using _lifetime = new Lifetime({
			value: undefined,
			cleanup: () => {
				released = true;
			},
			panics: quietRuntime(),
		});
	}

	// Then: it ended, with no dispose cause to supply
	assert(released, "using should have ended it");
});

Deno.test("a resource's deinit matches its init", async () => {
	// Given: a resource that opens files
	const panics = quietRuntime();
	const files = new Resource<string, { readonly path: string }>({
		init: (path) => ({ path }),
		deinit: () => {},
		panics,
	});
	const app = new Lifetime({ value: undefined, panics });

	// When: two are started under the app, then the app ends
	for (const path of ["a", "b"]) {
		const started = await files.start(path).wait();
		app.adopt(started.unwrap());
	}
	const before = files.outstanding();
	app.end();

	// Then: both were outstanding, and none are now
	assertEquals(before, 2, "two inits should be outstanding");

	assertEquals(files.outstanding(), 0, "every init should be deinit-ed");
});

Deno.test("a lifetime that never ends leaves its init unmatched", () => {
	// Given: a resource and a lifetime nobody ends
	const files = new Resource<string, string>({
		init: (path) => path,
		deinit: () => {},
		panics: quietRuntime(),
	});

	// When: it starts
	files.start("leaked");

	// Then: the count shows the leak; this is the hole in the guarantee
	assertEquals(files.outstanding(), 1, "a dropped lifetime escapes deinit");
});

Deno.test("childFrom builds a child from the parent's value", () => {
	// Given: a database and the transactions it hands out
	const log: string[] = [];
	const db = new Lifetime({
		value: { name: "db" },
		cleanup: () => void log.push("db closed"),
		panics: quietRuntime(),
	});

	// When: a child is built from it, its cleanup made beside its value
	const tx = db.childFrom((parent) => {
		const value = `${parent.name}/tx`;
		return { value, cleanup: () => void log.push(`${value} rolled back`) };
	});
	db.end();

	// Then: it was built, and released before the parent
	assert(tx.isSome(), "an alive parent should lend its value");

	assertEquals(
		log,
		["db/tx rolled back", "db closed"],
		"the child should release first",
	);
});

Deno.test("childFrom still works while the parent's children release", () => {
	// Given: a parent whose child builds a sibling from it while ending
	const log: string[] = [];
	const panics = quietRuntime();
	const db = new Lifetime({
		value: "db",
		cleanup: () => void log.push("db closed"),
		panics,
	});
	const late: Option<Lifetime<string>>[] = [];
	db.child({
		value: "flusher",
		cleanup: () => {
			late.push(
				db.childFrom((parent) => ({
					value: `${parent}/final-flush`,
					cleanup: () => void log.push("final flush"),
				})),
			);
		},
	});

	// When: the parent ends
	db.end();

	// Then: the late child was built, ended at once, before the parent's cleanup
	assert(late[0]?.isSome(), "Ending, before the own cleanup, still lends");

	assertEquals(log, ["final flush", "db closed"], "it ends before the parent");
});

Deno.test("childFrom gets None once the parent's own cleanup starts", () => {
	// Given: a parent that tries to build a child from inside its own cleanup
	let built: Option<Lifetime<string>> | undefined;
	let called = false;
	const db: Lifetime<string> = new Lifetime({
		value: "db",
		cleanup: () => {
			built = db.childFrom((parent) => {
				called = true;
				return { value: parent };
			});
		},
		panics: quietRuntime(),
	});

	// When: it ends
	db.end();

	// Then: nothing was built, and build never ran
	assert(built?.isNone(), "a released value should not be lent");

	assert(!called, "build should not run on a released value");
});

// ── A lifetime of a lifetime ────────────────────────────────────────────────

Deno.test("borrow: a lifetime held by its own child never goes stale", () => {
	// Given: a database lifetime, and a borrow of it made as its child
	const panics = quietRuntime();
	const seenByDb: string[] = [];
	const db: Lifetime<string> = new Lifetime({
		value: "db",
		cleanup: () => {
			seenByDb.push(borrow.phase().kind);
		},
		panics,
	});
	const borrow: Lifetime<Lifetime<string>> = db.child({ value: db });

	// When: the database ends, the very thing the borrow holds
	db.end();

	// Then: the borrow had ended before the database's cleanup ran, so it
	// never held a dead lifetime while Alive
	assertEquals(seenByDb, ["Ended"], "a child should end before its parent");
});

Deno.test("box: an owned lifetime can end early and go stale", () => {
	// Given: an outer lifetime that holds and owns an inner one
	const panics = quietRuntime();
	const inner = new Lifetime({ value: "conn", panics });
	const outer = new Lifetime({ value: inner, panics });
	outer.adopt(inner);

	// When: the inner ends on its own
	inner.end();

	// Then: the outer is still Alive, holding a lifetime that has ended
	assertEquals(outer.phase().kind, "Alive", "the outer should still be alive");

	assertEquals(inner.phase().kind, "Ended", "its value should have ended");
});

Deno.test("box, flattened: endWhen ties the outer's end to the inner", () => {
	// Given: an outer that owns an inner and ends when the inner starts ending
	const panics = quietRuntime();
	const order: string[] = [];
	const inner = new Lifetime({
		value: "conn",
		cleanup: () => void order.push("inner"),
		panics,
	});
	const outer = new Lifetime({
		value: inner,
		cleanup: () => void order.push("outer"),
		panics,
	});
	outer.adopt(inner);
	outer.endWhen(inner.ending);

	// When: the inner ends on its own
	inner.end();

	// Then: the outer ended with it, after it: alive only while both are
	assertEquals(outer.phase().kind, "Ended", "the outer should have ended");

	assertEquals(order, ["inner", "outer"], "the inner should release first");
});

// ── Resource combinators ────────────────────────────────────────────────────

/** A base resource that logs its init and deinit under `name`. */
function logged<I>({
	name,
	log,
	panics,
	fail = false,
	ledger,
}: {
	readonly name: string;
	readonly log: string[];
	readonly panics: PanicRuntime;
	readonly fail?: boolean;
	readonly ledger?: Ledger;
}): Resource<I, string> {
	return new Resource<I, string>({
		...(ledger === undefined ? {} : { ledger }),
		init: () => {
			if (fail) {
				throw new Error(`${name} refused`);
			}
			log.push(`init ${name}`);
			return name;
		},
		deinit: () => void log.push(`deinit ${name}`),
		panics,
	});
}

Deno.test("andThen picks the next recipe from the value", () => {
	// Given: a pool, and a connection recipe built from the pool's value,
	// reporting to a ledger the connections share
	const panics = quietRuntime();
	const log: string[] = [];
	const conns = new Ledger();
	const pool = logged<void>({ name: "pool", log, panics });
	const pooledConn = pool.andThen((name) => {
		return logged<void>({ name: `${name}/conn`, log, panics, ledger: conns });
	});

	// When: the composite starts and its lifetime ends
	const lifetime = pooledConn.start().poll().expectReady("sync").unwrap();
	const during = conns.outstanding();
	lifetime.end();

	// Then: the connection was released before its pool, and every tally,
	// the throwaway recipe's included, is back to 0
	assertEquals(
		log,
		["init pool", "init pool/conn", "deinit pool/conn", "deinit pool"],
		"release should mirror acquisition",
	);

	assertEquals(during, 1, "the ledger should see the held connection");

	assertEquals(
		[pool.outstanding(), conns.outstanding(), pooledConn.outstanding()],
		[0, 0, 0],
		"every init should be matched by a deinit",
	);
});

Deno.test("a failed later step releases what was already acquired", () => {
	// Given: a pool whose connection refuses
	const panics = quietRuntime();
	const log: string[] = [];
	const pool = logged<void>({ name: "pool", log, panics });
	const refusing = logged<void>({ name: "conn", log, panics, fail: true });

	// When: the composite starts
	const outcome = pool
		.andThen(() => refusing)
		.start()
		.poll()
		.expectReady("sync");
	// {}

	// Then: it settled Panicked, and the pool was released first
	assert(outcome.isPanicked(), "the composite should fail");

	assertEquals(log, ["init pool", "deinit pool"], "the pool should not leak");

	assertEquals(pool.outstanding(), 0, "the pool's tally should be 0");
});

Deno.test("a next that panics releases what was already acquired", () => {
	// Given: a pool whose andThen panics while picking the next recipe
	const panics = quietRuntime();
	const log: string[] = [];
	const pool = logged<void>({ name: "pool", log, panics });
	const broken = pool.andThen((): Resource<void, string> => {
		throw new Error("no recipe for that pool");
	});

	// When: it starts
	const outcome = broken.start().poll().expectReady("sync");

	// Then: it failed, and the pool was still released
	assert(outcome.isPanicked(), "the composite should fail");

	assertEquals(pool.outstanding(), 0, "the pool should not leak");
});

Deno.test("zip acquires both from one input and releases in reverse", () => {
	// Given: two files opened from the same directory
	const panics = quietRuntime();
	const log: string[] = [];
	const both = logged<string>({ name: "a", log, panics }).zip(
		logged<string>({ name: "b", log, panics }),
	);

	// When: it starts and ends
	const lifetime = both.start("/tmp").poll().expectReady("sync").unwrap();
	const value = lifetime.phase();
	lifetime.end();

	// Then: the value is the pair, and b released before a
	assertEquals(
		value,
		{ kind: "Alive", value: ["a", "b"] },
		"the value should be both",
	);

	assertEquals(
		log,
		["init a", "init b", "deinit b", "deinit a"],
		"release should mirror acquisition",
	);
});

Deno.test("map changes the value; release still gets the original", () => {
	// Given: a connection whose value is mapped to its length
	const panics = quietRuntime();
	const log: string[] = [];
	const conn = logged<void>({ name: "conn", log, panics });
	const length = conn.map((name) => name.length);

	// When: it starts and ends
	const lifetime = length.start().poll().expectReady("sync").unwrap();
	const value = lifetime.phase();
	lifetime.end();

	// Then: the mapped value was handed out, and conn was still deinit-ed
	assertEquals(value, { kind: "Alive", value: 4 }, "the value should map");

	assertEquals(log, ["init conn", "deinit conn"], "the original releases");
});

Deno.test("a recipe can start many times; its tally covers them all", () => {
	// Given: one composite recipe, its connections sharing a ledger
	const panics = quietRuntime();
	const log: string[] = [];
	const conns = new Ledger();
	const pool = logged<void>({ name: "pool", log, panics });
	const pooledConn = pool.andThen(() => {
		return logged<void>({ name: "conn", log, panics, ledger: conns });
	});

	// When: it starts twice, and only the first ends
	const first = pooledConn.start().poll().expectReady("sync").unwrap();
	pooledConn.start();
	first.end();

	// Then: one acquisition is still outstanding, at every level
	assertEquals(
		[pooledConn.outstanding(), pool.outstanding(), conns.outstanding()],
		[1, 1, 1],
		"one start should still be held",
	);
});

// ── Concurrent acquisition ──────────────────────────────────────────────────

/** A resource whose `init` waits for the test to settle it. */
function gated<I>({
	name,
	log,
	gates,
	panics,
}: {
	readonly name: string;
	readonly log: string[];
	readonly gates: Map<string, PromiseWithResolvers<string>>;
	readonly panics: PanicRuntime;
}): Resource<I, string> {
	return new Resource<I, string>({
		init: () => {
			log.push(`start ${name}`);
			const gate = Promise.withResolvers<string>();
			gates.set(name, gate);
			return gate.promise;
		},
		deinit: () => void log.push(`deinit ${name}`),
		panics,
	});
}

Deno.test("zip starts both inits before either settles", async () => {
	// Given: two resources whose inits wait on gates
	const panics = quietRuntime();
	const log: string[] = [];
	const gates = new Map<string, PromiseWithResolvers<string>>();
	const both = gated<void>({ name: "a", log, gates, panics }).zip(
		gated<void>({ name: "b", log, gates, panics }),
	);

	// When: it starts, and only then are the gates opened, b first
	const starting = both.start();
	const startedBeforeAnySettled = [...log];
	gates.get("b")?.resolve("b");
	gates.get("a")?.resolve("a");
	const lifetime = (await starting.wait()).unwrap();
	await lifetime.end().wait();

	// Then: both had started at once, and release reverses the order they
	// were acquired in (b, then a), not the order they were given
	assertEquals(
		startedBeforeAnySettled,
		["start a", "start b"],
		"both inits should run concurrently",
	);

	assertEquals(
		log.slice(2),
		["deinit a", "deinit b"],
		"release should mirror acquisition",
	);
});

Deno.test("all releases what succeeded when one init fails", async () => {
	// Given: three concurrent inits, the middle one about to fail
	const panics = quietRuntime();
	const log: string[] = [];
	const gates = new Map<string, PromiseWithResolvers<string>>();
	const names = ["a", "b", "c"];
	const [first, ...rest] = names.map((name) => {
		return gated<void>({ name, log, gates, panics });
	});
	if (first === undefined) {
		throw new Error("names is non-empty");
	}
	const every = Resource.all([first, ...rest]);

	// When: a and c succeed, b fails
	const starting = every.start();
	gates.get("a")?.resolve("a");
	gates.get("b")?.reject(new Error("b refused"));
	gates.get("c")?.resolve("c");
	const outcome = await starting.wait();

	// Then: it failed once every init had settled, and start released what
	// succeeded, c then a. Nothing leaked
	assert(outcome.isPanicked(), "all should fail");

	assertEquals(
		log.slice(3),
		["deinit c", "deinit a"],
		"what succeeded should be released, in reverse",
	);

	assertEquals(
		[first, ...rest].map((r) => r.outstanding()),
		[0, 0, 0],
		"every successful init should be matched",
	);
});

// ── Ledger stats ────────────────────────────────────────────────────────────

Deno.test("a ledger keeps a pool's primitive stats", () => {
	// Given: a connection recipe reporting to a pool's ledger, with a fake clock
	const panics = quietRuntime();
	let now = 0;
	const pool = new Ledger({ clock: () => now });
	let refuse = false;
	let failDeinit = false;
	const conn = new Resource<void, string>({
		init: () => {
			if (refuse) {
				throw new Error("pool exhausted");
			}
			return "conn";
		},
		deinit: () => {
			if (failDeinit) {
				throw new Error("socket already closed");
			}
		},
		panics,
		ledger: pool,
	});
	const take = (): Lifetime<string> => {
		return conn.start().poll().expectReady("sync").unwrap();
	};

	// When: two are held at once, released after 5 and 20 ticks (the second
	// one's deinit failing), and one init is refused
	const a = take();
	const b = take();
	now = 5;
	a.end();
	now = 20;
	failDeinit = true;
	b.end();
	refuse = true;
	conn.start();

	// Then: the stats say so
	assertEquals(
		pool.stats(),
		{
			inits: 2,
			deinits: 2,
			outstanding: 0,
			peak: 2,
			failedInits: 1,
			failedDeinits: 1,
			held: Some({ total: 25, longest: 20 }),
		},
		"the ledger should record every init, deinit and hold",
	);
});

Deno.test("without a clock a ledger reports no hold times", () => {
	// Given: a ledger with no clock
	const ledger = new Ledger();

	// When: its stats are read
	const { held } = ledger.stats();

	// Then: hold times are None, not zeros
	assertEquals(held, None(), "no clock should mean no hold times");
});

Deno.test("allOutcomes gathers several panics as one OutcomesPanicked", () => {
	// Given: three settled outcomes, two of them panics
	const vows = [
		resolved<Outcome<number>>(Panicked("first")),
		resolved<Outcome<number>>(Ok(1)),
		resolved<Outcome<number>>(Panicked("second")),
	];

	// When: they're gathered
	const payload = allOutcomes(vows).poll().expectReady("sync").unwrapPanicked();
	// {}

	// Then: one panic, named after its issue, holding both in order
	assert(payload instanceof Panic, "the payload should be a Panic");

	assertEquals(
		payload.name,
		`Panic (${OUTCOMES_PANICKED})`,
		"it should be named after the issue",
	);
});
