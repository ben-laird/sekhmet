/**
 * `isolated` and `isolatedValue` run nun's work under a caller's panic boundary and hands the
 * boundary a spent-after-one-call closure that returns `undefined`: what
 * the work returns stays with nun, and a boundary that skips the work
 * leaves a `nun/BoundarySkippedWork` panic (#357, nun R32).
 */

import { definePanicRuntime, type PanicBoundary } from "@sekhmet/panic";
import * as outcomes from "@sekhmet/panic/outcome/mini";
import { assertEquals } from "@std/assert";
import { isolatedValue } from "./isolated.ts";

/** What the work returns, which only nun should see. */
const RESULT = "handlers";

/** A real runtime whose hook keeps nothing and prints nothing. */
function quietRuntime(): ReturnType<typeof definePanicRuntime> {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return panics;
}

Deno.test("isolated returns the work's result to nun and nothing to the boundary", () => {
	// Given: a boundary that keeps the function it is handed and what it returned
	const real = quietRuntime();
	const handed: (() => unknown)[] = [];
	const returned: unknown[] = [];
	const panics: PanicBoundary = {
		catchUnwind: (fn) => {
			handed.push(fn);
			return real.catchUnwind(() => {
				const value = fn();
				returned.push(value);
				return value;
			});
		},
		resumeUnwind: real.resumeUnwind,
	};
	let runs = 0;

	// When: nun's work runs under it, and the boundary calls its function again
	const outcome = isolatedValue({
		panics,
		run: () => {
			runs += 1;
			return RESULT;
		},
	});
	const again = handed.map((fn) => fn());

	// Then: nun got the result, the boundary got nothing, and the work ran once
	assertEquals(
		outcome,
		outcomes.Ok(RESULT),
		"nun should get what the work returned",
	);

	assertEquals(returned, [undefined], "the boundary should get nothing back");

	assertEquals(again, [undefined], "a replayed function should return nothing");

	assertEquals(runs, 1, "the work should run once");
});

Deno.test("isolated hands back what the work threw as Panicked", () => {
	// Given: work that throws, under a real runtime
	const panics = quietRuntime();
	const thrown = new Error("boom");

	// When: it runs isolated
	const outcome = isolatedValue({
		panics,
		run: () => {
			throw thrown;
		},
	});

	// Then: the outcome is Panicked, with the runtime's panic around the throw
	assertEquals(
		outcomes.isPanicked(outcome),
		true,
		"a throw should be Panicked",
	);
});

Deno.test("a boundary that settles Ok without the work returning leaves nun/BoundarySkippedWork", () => {
	// Given: a boundary that swallows a throw by calling its function again
	const real = quietRuntime();
	const panics: PanicBoundary = {
		catchUnwind: (fn) => {
			return real.catchUnwind(() => {
				try {
					return fn();
				} catch {
					return fn();
				}
			});
		},
		resumeUnwind: real.resumeUnwind,
	};

	// When: nun's work throws under it
	const outcome = isolatedValue({
		panics,
		run: () => {
			throw new Error("boom");
		},
	});

	// Then: nun treats the skipped work as a panic, never as a result
	const payload = outcomes.unwrapPanicked(outcome);

	assertEquals(
		payload instanceof Error ? payload.name : undefined,
		"Panic (nun/BoundarySkippedWork)",
		"a skipped run should be a nun/BoundarySkippedWork panic",
	);
});
