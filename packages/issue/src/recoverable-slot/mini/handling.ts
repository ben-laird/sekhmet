/**
 * Handling what a slot holds: `attempt` runs a recovery on it, `handle` gives
 * it a residue directly, and `recoverWith` attempts the slot in a `Result`'s
 * `Err`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import {
	type Outcome,
	Err as OutcomeErr,
	Ok as OutcomeOk,
	Panicked as OutcomePanicked,
} from "@sekhmet/panic/outcome/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { map, resolved, type Vow } from "@sekhmet/vow/mini";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "@/src/attempt/mini/core.ts";
import { Handled as HandledState } from "@/src/recoverable/mini/core.ts";
import { type Recovery, run } from "@/src/recovery/mini/core.ts";
import { state } from "./accessors.ts";
import type { RecoverableSlot } from "./core.ts";

/**
 * Handles the slot with `residue`: an unhandled one moves to
 * `Handled(residue)`, and a handled one keeps the residue it holds.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @param self The slot to handle
 * @param residue The residue to handle it with
 * @returns `Handled(residue)`, or `AlreadyHandled` with the residue it held
 */
export function handle<T, R>(
	self: RecoverableSlot<T, R>,
	residue: R,
): Attempt<R, never> {
	return match(state(self))({
		Handled: (existing) => AlreadyHandled<R, never>(existing),
		Unhandled: () => {
			getStructParams(self).state = HandledState<T, R>(residue);
			return Handled<R, never>(residue);
		},
	});
}

/**
 * Attempts to handle the slot with a recovery. An unhandled slot runs it on
 * its value; a handled one doesn't, and the attempt is `AlreadyHandled`.
 *
 * When the recovery settles, the state is read again: the first attempt to
 * finish with a residue wins, and a later one, whether it succeeds or fails,
 * is `AlreadyHandled` with the winner's. A `Panicked` outcome stays
 * `Panicked`, so a bug is never hidden.
 *
 * Each attempt on an unhandled slot runs its recovery: attempts are not
 * shared. One still running isn't told when another wins; it settles when its
 * own recovery does.
 *
 * A callback that throws follows `Recovery`'s rule for throws: a sync chain
 * throws to the caller, and an async one leaves this attempt pending (#127).
 * Either way the slot stays unhandled, so it may be attempted again.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @template E The error the recovery fails with
 * @param self The slot to handle
 * @param recovery The repair to run on its value
 * @returns A vow of how the attempt ended
 */
export function attempt<T, R, E>(
	self: RecoverableSlot<T, R>,
	recovery: Recovery<T, R, E>,
): Vow<Attempt<R, E>> {
	return match(state(self))({
		Handled: (existing) => resolved(AlreadyHandled<R, E>(existing)),
		Unhandled: (held) => {
			return map(run(recovery, held), (ended): Attempt<R, E> => {
				return match(ended)({
					Ok: (residue) => handle(self, residue),
					Err: (error) => {
						return match(state(self))({
							Handled: (existing) => AlreadyHandled<R, E>(existing),
							Unhandled: () => Failed<R, E>(error),
						});
					},
					Panicked: (payload) => Panicked<R, E>(payload),
				});
			});
		},
	});
}

/**
 * What {@linkcode recoverWith} takes.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @template E The error the recovery fails with
 */
export interface RecoverWithOptions<T, R, E> {
	/** A residue, or the slot that stands in for it */
	readonly result: Result<R, RecoverableSlot<T, R>>;
	/** The repair to run on the slot's value */
	readonly recovery: Recovery<T, R, E>;
}

/**
 * Attempts the slot in a `Result`'s `Err` with a recovery. A handled slot
 * gives `Ok(residue)`; a failed attempt gives the same, still unhandled slot
 * as `Err`, dropping the recovery's error; a panic gives `Panicked`.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 * @template E The error the recovery fails with
 * @param options The result to recover, and the recovery to attempt its slot
 *   with
 * @returns A vow of the residue as `Ok`, the still unhandled slot as `Err`, or
 *   a panic as `Panicked`
 */
export function recoverWith<T, R, E>(
	options: RecoverWithOptions<T, R, E>,
): Vow<Outcome<R, RecoverableSlot<T, R>, unknown>> {
	const { result, recovery } = options;
	type Recovered = Outcome<R, RecoverableSlot<T, R>, unknown>;

	return match(result)({
		Ok: (residue) => resolved<Recovered>(OutcomeOk(residue)),
		Err: (self) => {
			return map(attempt(self, recovery), (ended): Recovered => {
				return match(ended)({
					AlreadyHandled: (residue) => OutcomeOk(residue),
					Handled: (residue) => OutcomeOk(residue),
					Failed: () => OutcomeErr(self),
					Panicked: (payload) => OutcomePanicked(payload),
				});
			});
		},
	});
}
