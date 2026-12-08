/**
 * Internal: how a combinator tells a failed end from a clean one. The
 * package never exports this module.
 *
 * @module
 */

import { isErr, Result } from "@sekhmet/enum/result/mini";
import { isOkAnd, type Outcome } from "@sekhmet/panic/outcome/mini";

/**
 * Whether an end is an expected failure: `Ok(Err(error))`, the end
 * `failFast` gives a stream whose source sent an `Err`. Any `Result` end
 * counts, whatever stream built it.
 *
 * @param outcome The end's outcome
 * @returns Whether it holds an `Err`
 */
export function isErrEnd(outcome: Outcome<unknown>): boolean {
	return isOkAnd(outcome, (end) => end instanceof Result && isErr(end));
}
