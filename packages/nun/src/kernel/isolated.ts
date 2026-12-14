/**
 * Internal: how nun runs its own work under a caller's panic boundary
 * without handing the boundary anything it could reuse. The package never
 * exports this module.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { toPanic } from "@sekhmet/issue/issue/mini/raise";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome/mini/core";
import { unwrapPanicked } from "@sekhmet/panic/outcome/mini/panic";
import { isPanicked } from "@sekhmet/panic/outcome/mini/predicates";
import { poll } from "@sekhmet/vow/mini";

/**
 * Runs nun's work under `panics`, which reports a throw once, and hands
 * the boundary a closure that is spent after its first call and returns
 * `undefined`. A runtime that keeps the closure and calls it again runs
 * nothing, so a caller's runtime can't replay nun's work (nun R32). The
 * cost on the hot path is two flags in the closure it already allocated.
 *
 * `run` must be synchronous. For work whose result nun needs, use
 * {@linkcode isolatedValue}, which keeps the result on nun's side.
 *
 * @param options The boundary, and the work
 * @returns The boundary's `Ok`, or `Panicked` of what the work threw;
 *   `Panicked` of a `nun/BoundarySkippedWork` panic when the boundary
 *   settled `Ok` without the work returning
 */
export function isolated({
	panics,
	run,
}: {
	readonly panics: PanicBoundary;
	readonly run: () => void;
}): Outcome<void> {
	let spent = false;
	let ran = false;
	const caught = panics.catchUnwind((): undefined => {
		if (spent) return;
		spent = true;
		run();
		ran = true;
	});
	const outcome = expectReady(
		poll(caught),
		"nun's own work runs synchronously",
	);
	if (ran || isPanicked(outcome)) return outcome;
	return Panicked(skippedWork());
}

/**
 * {@linkcode isolated} for work whose result nun needs: what `run` returns
 * (an operator's handlers, a tracer's id, a sender callback's value) is
 * written to a local on nun's side, and the boundary sees `undefined`, so
 * a caller's runtime can neither replay the work nor read its result. A
 * thenable `run` returns is kept as data, never adopted.
 *
 * @param options The boundary, and the work
 * @returns `Ok` of what `run` returned, or `Panicked` of what it threw;
 *   `Panicked` of a `nun/BoundarySkippedWork` panic when the boundary
 *   settled `Ok` without `run` returning
 */
export function isolatedValue<V>({
	panics,
	run,
}: {
	readonly panics: PanicBoundary;
	readonly run: () => V;
}): Outcome<V> {
	let result: Outcome<V> | undefined;
	const outcome = isolated({
		panics,
		run: () => {
			result = Ok(run());
		},
	});
	if (isPanicked(outcome)) return Panicked(unwrapPanicked(outcome));
	return result ?? Panicked(skippedWork());
}

/**
 * The panic a boundary that settled `Ok` without running nun's work
 * leaves: nun can't go on as if the work ran.
 */
function skippedWork(): unknown {
	return toPanic(
		issue({
			value: undefined,
			code: "nun/BoundarySkippedWork",
			message:
				"A panic boundary settled Ok without running nun's work to its end.",
			hint: "A PanicBoundary's catchUnwind calls the function it is given, once, and settles with what it did.",
		}),
	);
}
