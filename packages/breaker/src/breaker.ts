/**
 * {@linkcode Breaker}: a circuit breaker on `@sekhmet/machine`, and its
 * {@linkcode Breaker.guard} over a `Recovery`.
 *
 * @module
 */

import { isolate, match, union } from "@sekhmet/enum/core/mini";
import { FailedClosed, type FailureMode } from "@sekhmet/enum/failure-mode";
import {
	failureMode,
	type FailureMode as MiniFailureMode,
} from "@sekhmet/enum/failure-mode/mini";
import {
	isOk as isResultOk,
	mapErr,
	type Result,
	Err as ResultErr,
	Ok as ResultOk,
} from "@sekhmet/enum/result/mini";
import { value as issueValue } from "@sekhmet/issue/issue/mini/accessors";
import {
	type Machine,
	machineWithWriter,
	type Rejection,
	type State,
	type Table,
	type Writer,
} from "@sekhmet/machine";
import { isPanicHookFailure, type PanicBoundary } from "@sekhmet/panic/mini";
import {
	isOkAnd,
	isPanicked,
	map as mapOutcome,
	Ok,
	type Outcome,
	Panicked,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import {
	andThen,
	map,
	resolved,
	type Vow,
	vowWithResolver,
} from "@sekhmet/vow/mini";
import {
	type Admission,
	Failure,
	Probe,
	Release,
	Success,
	Trial,
} from "./event/main/mod.ts";
import { Blocked, Failed, type GuardError } from "./guard-error/main/mod.ts";
import { Recovery } from "./recovery/main/mod.ts";
import { type Recovery as MiniRecovery, run } from "./recovery/mini/mod.ts";
import {
	type Clock,
	consecutiveFailures,
	cooldown,
	type ProbeRule,
	type TripRule,
} from "./rules.ts";
import type { BreakerRefusal, BreakerSpec } from "./spec.ts";
import { BreakerState, Closed, HalfOpen, Open } from "./state/main/mod.ts";

/**
 * Why a guarded call was turned away without running: the snapshot that
 * turned it away, and why. `"cooling down"` while open, before the probe
 * rule allows a trial; `"trial in flight"` while half open, since one trial
 * runs at a time; `"busy"` when the breaker moved while the call was being
 * admitted.
 */
export interface Turnaway {
	/** The snapshot that turned the call away */
	readonly state: BreakerState;
	/** Why */
	readonly reason: "cooling down" | "trial in flight" | "busy";
}

/**
 * What a guard does with a call the breaker turns away: `FailedOpen(residue)`
 * answers it with a stand-in residue (a cache, a default), so the caller goes
 * on; `FailedClosed(details)` blocks it, and the guard fails with
 * `Blocked(details)`. The stand-in has the guarded recovery's own residue
 * type; a policy that only blocks, like {@linkcode failClosed}, is a
 * `FailureMode<never, C>` and fits any guard, since `FailureMode` is
 * covariant. A policy may answer with a mini or a main `FailureMode`.
 *
 * A policy that throws is a panic: the guard runs it under the breaker's
 * panic boundary, which reports it once, and the guarded call settles
 * `Panicked` with it, whether the call was turned away at once or later,
 * from inside the machine's queue (a call made from inside a rule). If the
 * boundary's hook throws too (a double fault), the call still settles
 * `Panicked` with the policy's own panic, and the `Panic (panic/HookFailure)`
 * escapes, never reported again: out of the guarded call's `run` when it
 * was turned away at once (so the caller gets the throw), or else out of
 * whichever send drained the machine's queue, once the queue has drained.
 *
 * @template R The guarded recovery's residue, which a stand-in must have
 * @template C The details of blocking
 */
export type OpenPolicy<R, C> = (turnaway: Turnaway) => MiniFailureMode<R, C>;

/**
 * The v1 open-state policy: block every call turned away, with the
 * {@linkcode Turnaway} as the details.
 *
 * @param turnaway Why the call was turned away
 * @returns `FailedClosed(turnaway)`, a main `FailureMode`
 */
export function failClosed(turnaway: Turnaway): FailureMode<never, Turnaway> {
	return FailedClosed(turnaway);
}

/**
 * What a guard is given: the recovery, and the open-state policy. The
 * policy's stand-in has the recovery's own residue type `R`, so a guarded
 * recovery's residue is never widened to a union.
 */
export interface GuardOptions<T, R, E, C> {
	/** The call the breaker guards */
	readonly recovery: MiniRecovery<T, R, E>;
	/**
	 * What to do with a call the breaker turns away; it runs under the
	 * breaker's panic boundary, so a throw settles the call `Panicked`
	 */
	readonly whenOpen: OpenPolicy<NoInfer<R>, C>;
}

/** What a breaker is built from. */
export interface BreakerOptions {
	/** The time now; never `Date.now()` unless you pass it */
	readonly clock: Clock;
	/** The boundary the breaker's rules, clock and open-state policies run under */
	readonly panics: PanicBoundary;
	/** Should `Closed` open? By default, after 5 failures in a row */
	readonly trips?: TripRule;
	/** May `Open` try a trial? By default, after a 30-second cooldown */
	readonly probes?: ProbeRule;
}

/**
 * A circuit breaker: it stops calling a dependency that keeps failing,
 * waits, then lets one trial through to probe it again.
 *
 * - **`Closed({ failures, era })`** lets calls through and counts failures
 *   in a row; the trip rule decides when it opens. A result whose call was
 *   let through in an earlier closed era doesn't count.
 * - **`Open(since)`** turns calls away until the probe rule allows a trial,
 *   then moves to `HalfOpen`.
 * - **`HalfOpen(trials)`** lets one trial through at a time: its success
 *   closes the breaker, its failure (or panic) opens it again. A trial
 *   whose report panics (a clock or rule that throws) settles `Panicked`
 *   and frees its slot.
 *
 * Its predicates are booleans, since its state moves; `state()` returns a
 * snapshot to narrow.
 *
 * @example
 * ```ts
 * import { FailedOpen } from "@sekhmet/enum/failure-mode";
 * import { Err } from "@sekhmet/enum/result";
 * import { sync } from "@sekhmet/breaker/recovery";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Breaker, consecutiveFailures } from "@sekhmet/breaker";
 * import { assert, assertEquals } from "@std/assert";
 *
 * // How many failures in a row open the breaker.
 * const THRESHOLD = 2;
 *
 * const breaker = new Breaker({
 * 	clock: () => 0,
 * 	panics: definePanicRuntime(),
 * 	trips: consecutiveFailures(THRESHOLD),
 * });
 * const flaky = breaker.guard({
 * 	recovery: sync<string, number, string>(() => Err("timeout")),
 * 	whenOpen: () => FailedOpen(0), // a stand-in of the residue's own type
 * });
 *
 * await flaky.run("ping").wait();
 * await flaky.run("ping").wait();
 *
 * assert(breaker.isOpen(), "two failures in a row should open the breaker");
 *
 * assertEquals(
 * 	(await flaky.run("ping").wait()).unwrap().unwrap(),
 * 	0,
 * 	"a call turned away should be answered with the stand-in",
 * );
 * ```
 */
export class Breaker {
	readonly #machine: Machine<BreakerSpec>;
	readonly #writer: Writer<BreakerSpec>;
	readonly #panics: PanicBoundary;

	/**
	 * A closed breaker.
	 *
	 * @param options The clock, the panic boundary, and the trip and probe
	 *   rules (v1 defaults: 5 failures in a row; a 30-second cooldown)
	 */
	constructor({
		clock,
		panics,
		trips = consecutiveFailures(5),
		probes = cooldown(30_000),
	}: BreakerOptions) {
		const { machine, writer } = machineWithWriter<BreakerSpec>({
			initial: Closed({ failures: 0, era: 0 }),
			table: breakerTable({ trips, probes, clock }),
			panics,
		});
		this.#machine = machine;
		this.#writer = writer;
		this.#panics = panics;
	}

	/**
	 * The current snapshot, to narrow: it never changes.
	 *
	 * @returns The snapshot the breaker holds now, a main `BreakerState`
	 */
	state(): BreakerState {
		return BreakerState.fromMini(this.#machine.state());
	}

	/**
	 * How many transitions the breaker has made: its machine's generation,
	 * `0` for a new breaker and one more for every transition,
	 * self-transitions included. A failure or success counted in `Closed`
	 * moves it, as do a trip, a probe, a trial and the trial's result; a
	 * call turned away, or a result refused (from an earlier era, or not
	 * the trial), leaves it as it was. Record it when work starts to tell
	 * later whether the breaker has moved since.
	 *
	 * It is not the `era` in `Closed({ failures, era })`: the era is the
	 * generation the breaker last closed at, fixed for that closed stretch,
	 * while the generation goes on moving with every result counted in it.
	 * The two are equal only until a closed breaker counts its first result.
	 *
	 * @returns The generation of the snapshot the breaker holds now
	 *
	 * @example
	 * ```ts
	 * import { fail } from "@sekhmet/breaker/recovery";
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Breaker, failClosed } from "@sekhmet/breaker";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const breaker = new Breaker({ clock: () => 0, panics: definePanicRuntime() });
	 * const failing = breaker.guard({
	 * 	recovery: fail<string, string>("timeout"),
	 * 	whenOpen: failClosed,
	 * });
	 *
	 * assertEquals(breaker.generation(), 0, "a new breaker should be at generation 0");
	 *
	 * await failing.run("ping").wait();
	 *
	 * assertEquals(
	 * 	breaker.generation(),
	 * 	1,
	 * 	"a failure counted while closed should be one transition",
	 * );
	 *
	 * assertEquals(
	 * 	breaker.state().unwrapClosed().era,
	 * 	0,
	 * 	"the era should stay the generation the breaker closed at",
	 * );
	 * ```
	 */
	generation(): number {
		return this.#machine.generation();
	}

	/**
	 * Whether the breaker is closed now.
	 *
	 * @returns A boolean, not a guard: the state may move after the check
	 */
	isClosed(): boolean {
		return isolate(this.#machine.state(), "Closed");
	}

	/**
	 * Whether the breaker is open now.
	 *
	 * @returns A boolean, not a guard: the state may move after the check
	 */
	isOpen(): boolean {
		return isolate(this.#machine.state(), "Open");
	}

	/**
	 * Whether the breaker is half open now.
	 *
	 * @returns A boolean, not a guard: the state may move after the check
	 */
	isHalfOpen(): boolean {
		return isolate(this.#machine.state(), "HalfOpen");
	}

	/**
	 * Wraps a recovery in the breaker. A call the breaker lets through runs
	 * the recovery, and its outcome is reported: `Ok(Ok(residue))` as a
	 * success, `Ok(Err(error))` or `Panicked` as a failure. A call it turns
	 * away never runs; `whenOpen` answers it with a stand-in residue
	 * (`FailedOpen`) or blocks it (`FailedClosed`, settling
	 * `Ok(Err(Blocked(details)))`).
	 *
	 * The guarded recovery stays synchronous when the recovery is.
	 *
	 * @param options The recovery, and the open-state policy
	 * @returns The guarded recovery
	 */
	guard<T, R, E, C = never>({
		recovery,
		whenOpen,
	}: GuardOptions<T, R, E, C>): Recovery<T, R, GuardError<E, C>> {
		return new Recovery<T, R, GuardError<E, C>>((value) => {
			// Its own vow, so a double fault can settle it before it escapes.
			const { vow, resolve } =
				vowWithResolver<Outcome<Result<R, GuardError<E, C>>>>();
			const guarded = andThen(this.#admit(), (admission) => {
				return match(admission)<Vow<Outcome<Result<R, GuardError<E, C>>>>>({
					Ok: (admitted) => {
						return match(admitted)<Vow<Outcome<Result<R, GuardError<E, C>>>>>({
							Ok: (through) => {
								return this.#call({ recovery, value, admitted: through });
							},
							Err: (turnaway) => {
								return this.#answer({ whenOpen, turnaway, settle: resolve });
							},
						});
					},
					Panicked: (payload) => {
						return resolved(Panicked<Result<R, GuardError<E, C>>>(payload));
					},
				});
			});
			map(guarded, resolve);
			return vow;
		});
	}

	#call<T, R, E, C>({
		recovery,
		value,
		admitted,
	}: {
		readonly recovery: MiniRecovery<T, R, E>;
		readonly value: T;
		readonly admitted: Admission;
	}): Vow<Outcome<Result<R, GuardError<E, C>>>> {
		return andThen(run(recovery, value), (outcome) => {
			const succeeded = isOkAnd(outcome, isResultOk);
			const report = succeeded ? Success(admitted) : Failure(admitted);
			return map(this.#writer.send(report), (reported) => {
				if (isPanicked(reported)) {
					// Its handler reads no clock or rule, so it can't panic the same way.
					this.#writer.send(Release(admitted));
					if (!isPanicked(outcome)) return Panicked(unwrapPanicked(reported));
				}
				return mapOutcome(outcome, (result) => {
					return mapErr(result, (error) => Failed<E, C>(error));
				});
			});
		});
	}

	/**
	 * Answers a turnaway with the open-state policy, under the boundary. On a
	 * double fault it settles the call with the policy's panic, then rethrows.
	 */
	#answer<R, E, C>({
		whenOpen,
		turnaway,
		settle,
	}: {
		readonly whenOpen: OpenPolicy<R, C>;
		readonly turnaway: Turnaway;
		readonly settle: (outcome: Outcome<Result<R, GuardError<E, C>>>) => void;
	}): Vow<Outcome<Result<R, GuardError<E, C>>>> {
		try {
			return this.#panics.catchUnwind(() => {
				return answer<R, E, C>({ whenOpen, turnaway });
			});
		} catch (thrown: unknown) {
			if (isPanicHookFailure(thrown))
				settle(Panicked(issueValue(thrown.cause).payload));
			throw thrown;
		}
	}

	/** Lets a call through: `Closed` always, `Open` and `HalfOpen` as the trial. */
	#admit(): Vow<Outcome<Result<Admission, Turnaway>>> {
		const state = this.#machine.state();
		if (isolate(state, "Closed")) {
			const generation = this.#machine.generation();
			return resolved(Ok(ResultOk({ through: "closed", generation })));
		}
		if (isolate(state, "Open")) {
			return andThen(
				this.#writer.sendFrom({ state, event: Probe() }),
				(probed) => {
					return match(probed)<Vow<Outcome<Result<Admission, Turnaway>>>>({
						Ok: (sent) => {
							return match(sent)<Vow<Outcome<Result<Admission, Turnaway>>>>({
								Ok: () => this.#trial(),
								Err: (rejection) => {
									return resolved(Ok(ResultErr(turnaway(rejection))));
								},
							});
						},
						Panicked: (payload) => resolved(Panicked(payload)),
					});
				},
			);
		}

		return this.#trial();
	}

	#trial(): Vow<Outcome<Result<Admission, Turnaway>>> {
		const state = this.#machine.state();
		if (!isolate(state, "HalfOpen")) {
			return resolved(Ok(ResultErr(turnawayAt({ state, reason: "busy" }))));
		}

		return map(this.#writer.sendFrom({ state, event: Trial() }), (tried) => {
			return mapOutcome(tried, (sent) => {
				return match(sent)<Result<Admission, Turnaway>>({
					Ok: ({ toGeneration }) => {
						return ResultOk({ through: "trial", generation: toGeneration });
					},
					Err: (rejection) => ResultErr(turnaway(rejection)),
				});
			});
		});
	}
}

function turnaway(rejection: Rejection<BreakerSpec>): Turnaway {
	return match(rejection)<Turnaway>({
		Refused: ({ state, refusal }) => {
			return turnawayAt({ state, reason: reasonOf(refusal) });
		},
		Unhandled: ({ state }) => turnawayAt({ state, reason: "busy" }),
		Stale: ({ state }) => turnawayAt({ state, reason: "busy" }),
	});
}

function reasonOf(refusal: BreakerRefusal): Turnaway["reason"] {
	if (refusal === "not the trial" || refusal === "earlier era") return "busy";
	return refusal;
}

/** A turnaway naming the machine's snapshot as a main `BreakerState`. */
function turnawayAt({
	state,
	reason,
}: {
	readonly state: State<BreakerSpec>;
	readonly reason: Turnaway["reason"];
}): Turnaway {
	return { state: BreakerState.fromMini(state), reason };
}

function answer<R, E, C>({
	whenOpen,
	turnaway,
}: {
	readonly whenOpen: OpenPolicy<R, C>;
	readonly turnaway: Turnaway;
}): Result<R, GuardError<E, C>> {
	return failureMode(whenOpen(turnaway), {
		onOpen: (residue): Result<R, GuardError<E, C>> => ResultOk(residue),
		onClosed: (details) => ResultErr(Blocked<E, C>(details)),
	});
}

function breakerTable({
	trips,
	probes,
	clock,
}: {
	readonly trips: TripRule;
	readonly probes: ProbeRule;
	readonly clock: Clock;
}): Table<BreakerSpec> {
	return {
		Closed: {
			Success: ({ state, event }) => {
				const { era } = union(state);
				if (union(event).generation < era) return ResultErr("earlier era");
				return ResultOk(Closed({ failures: 0, era }));
			},
			Failure: ({ state, event }) => {
				const { failures: before, era } = union(state);
				if (union(event).generation < era) return ResultErr("earlier era");
				const failures = before + 1;
				if (trips({ failures })) return ResultOk(Open(clock()));
				return ResultOk(Closed({ failures, era }));
			},
		},
		Open: {
			Probe: ({ state }) => {
				if (!probes({ since: union(state), now: clock() })) {
					return ResultErr("cooling down");
				}
				return ResultOk(HalfOpen(0));
			},
		},
		HalfOpen: {
			Trial: ({ state }) => {
				if (union(state) > 0) return ResultErr("trial in flight");
				return ResultOk(HalfOpen(union(state) + 1));
			},
			Success: ({ event, generation }) => {
				if (union(event).through !== "trial") return ResultErr("not the trial");
				// The era is the closing transition's toGeneration.
				return ResultOk(Closed({ failures: 0, era: generation + 1 }));
			},
			Failure: ({ event }) => {
				if (union(event).through !== "trial") return ResultErr("not the trial");
				return ResultOk(Open(clock()));
			},
			Release: ({ event }) => {
				// Defensive: a closed call's report only panics in Closed.
				if (union(event).through !== "trial") return ResultErr("not the trial");
				return ResultOk(HalfOpen(0));
			},
		},
	};
}
