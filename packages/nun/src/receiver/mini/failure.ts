/**
 * Internal: how a combinator tells a failed end from a clean one. The
 * package never exports this module.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { isErr, Result, unwrapErr } from "@sekhmet/enum/result/mini";
import {
	isOk,
	isOkAnd,
	type Outcome,
	unwrap,
} from "@sekhmet/panic/outcome/mini";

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

/**
 * The error an `Err` end holds, if it is one (see {@linkcode isErrEnd}).
 *
 * @param outcome The end's outcome
 * @returns The error, or `None`
 */
export function errOf(outcome: Outcome<unknown>): Option<unknown> {
	if (!isOk(outcome)) return None();
	const end = unwrap(outcome);
	if (end instanceof Result && isErr(end)) return Some(unwrapErr(end));
	return None();
}
