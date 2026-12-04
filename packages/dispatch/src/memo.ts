/**
 * A memo that runs its computation once and is poisoned if it throws, like
 * Rust's `LazyLock`. Private to the package: `map` uses it so its mapping
 * runs once however many readers it has.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { type Memo, Poisoned, Unset, Value } from "./memo/mini/mod.ts";

/** The code of the issue that causes a poison panic. */
export const POISONED_CODE = "dispatch/Poisoned";

/** The message of the issue that causes a poison panic: a stable sentence. */
export const POISONED_ISSUE_MESSAGE =
	"A mapped signal's mapping threw earlier, so the signal is poisoned.";

/** The message of the poison panic itself. */
export const POISONED_MESSAGE =
	"map's mapping panicked earlier; this signal is poisoned";

/** The value of the issue that causes a poison panic. */
export interface PoisonedInfo {
	/** What the computation threw on its first run */
	readonly cause: unknown;
}

/**
 * Wraps `compute` so it runs once, on the first call. Later calls return its
 * value without running it again. If it throws, the throw propagates to
 * that first caller, and every later call panics with a poison panic,
 * `Panic (dispatch/Poisoned)`, whose cause is an issue of that code holding
 * the original payload as its {@linkcode PoisonedInfo}.
 *
 * @param compute The computation to run once
 * @returns A function that runs `compute` on its first call and remembers
 *   the outcome
 */
export function once<A, U>(compute: (input: A) => U): (input: A) => U {
	let memo: Memo<U> = Unset<U>();
	return (input) => {
		return match(memo)({
			Unset: () => {
				try {
					const value = compute(input);
					memo = Value(value);
					return value;
				} catch (payload: unknown) {
					memo = Poisoned<U>(payload);
					throw payload;
				}
			},
			Value: (value) => value,
			Poisoned: (payload) => {
				const info: PoisonedInfo = { cause: payload };

				return raiseToPanic(
					issue({
						value: info,
						code: POISONED_CODE,
						message: POISONED_ISSUE_MESSAGE,
					}),
					{ message: POISONED_MESSAGE },
				);
			},
		});
	};
}
