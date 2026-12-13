/**
 * Internal: the misuse panics atum raises, each caused by an issue.
 * `atum/RunawayFlush` lives with the flush, in `transaction.ts`.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";

/**
 * Panics with `atum/WriteInMemo`: a memo's compute wrote a signal.
 *
 * @returns Never
 */
export function writeInMemo(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/WriteInMemo",
			message: "A memo's compute wrote a signal.",
			hint: "A memo derives a value from what it reads; write signals from an effect, or from outside the graph.",
		}),
	);
}

/**
 * Panics with `atum/CircularMemo`: a memo read itself while computing.
 *
 * @returns Never
 */
export function circularMemo(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/CircularMemo",
			message: "A memo read itself while computing.",
			hint: "A memo's sources must not lead back to it; break the cycle with a signal an effect writes.",
		}),
	);
}

/**
 * Panics with `atum/Unowned`: an effect was made with no owner.
 *
 * @returns Never
 */
export function unowned(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/Unowned",
			message: "An effect was made with no owner.",
			hint: "Make it inside root's run, or inside another effect's run; a memo's compute owns nothing.",
		}),
	);
}
