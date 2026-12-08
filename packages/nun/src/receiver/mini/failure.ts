/**
 * Internal: how a combinator tells a failed end from a clean one, and how
 * `failFast` lifts failures into the end, in mini's `Result` or main's.
 * The package never exports this module.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { isErr, Result, unwrapErr } from "@sekhmet/enum/result/mini";
import {
	isOk,
	isOkAnd,
	map as mapOutcome,
	type Outcome,
	Ok as Returned,
	unwrap,
} from "@sekhmet/panic/outcome/mini";
import type { Receiver } from "./core.ts";
import { operator } from "./operator.ts";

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

/**
 * `failFast` over the `Result` that `ok` and `err` build: each `Ok` value
 * passes, the first `Err` ends the output with `Ok(err(error))`, and the
 * source's own end passes as `Ok(ok(end))`, its close carried the same way.
 *
 * @param options The source of `Result`s, and how its end and its error
 *   become the output's end
 * @returns A receiver of the `Ok` values, whose end is a `Result`
 */
export function liftFailures<T, E, R, F>({
	source,
	ok,
	err,
}: {
	readonly source: Receiver<Result<T, E>, R>;
	readonly ok: (end: R) => F;
	readonly err: (error: E) => F;
}): Receiver<T, F> {
	return operator<Result<T, E>, R, T, F>({
		source,
		carry: ok,
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: (result) => {
							match(result)({
								Ok: sink.send,
								Err: (error) => sink.end(Returned(err(error))),
							});
						},
						Ended: (outcome) => {
							sink.end(mapOutcome(outcome, ok));
						},
					});
				},
			};
		},
	});
}
