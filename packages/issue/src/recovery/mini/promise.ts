/**
 * `fromPromise`: a recovery from a promise-returning repair, run under a
 * panic boundary. A rejection is an `Err`, except a `Panic`, which the
 * boundary reports and settles as `Panicked`.
 *
 * @module
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import type { PanicBoundary } from "@sekhmet/panic/mini/runtime";
import { fromCaught } from "@sekhmet/panic/outcome/mini";
import { map } from "@sekhmet/vow/mini";
import { Recovery } from "./core.ts";

/**
 * What {@linkcode fromPromise} takes: the promise-returning repair, and the
 * panic boundary it runs under.
 *
 * @template T The value of the issues it repairs
 * @template R The residue the promise fulfils with
 */
export interface FromPromiseOptions<T, R> {
	/** Turns the value into a promise of the residue */
	readonly repair: (value: T) => Promise<R>;
	/**
	 * The boundary that catches and reports a `Panic` the promise rejects
	 * with, and a dependent that throws when the recovery's vow resolves:
	 * pass the panic runtime itself
	 */
	readonly panics: PanicBoundary;
}

/**
 * A recovery from a promise-returning repair. A promise can fail and a vow
 * cannot, so the failure is carried in the value: fulfilment with a residue
 * is `Ok`, and a rejection is `Err` with the rejection reason, typed
 * `unknown` as a rejection always is (map it with `mapErr`). The rejection
 * is always handled, so it never surfaces as unhandled.
 *
 * The promise is settled under `panics.catchUnwind`, the top of the async
 * task, with the expected failure classified at the edge: the repair's
 * outcome is a `Result`, flattened into the vow's `Outcome` with
 * `fromCaught`. A rejection with a `Panic` is a bug in the repair, not a
 * failure to recover, so it is not an `Err` that `or` or `firstOf` would
 * move past: it unwinds to that boundary, whose hook reports it (once: not
 * again if this runtime already reported it), and the vow settles with the
 * boundary's `Panicked(payload)`. Every combinator stops at it, and an
 * attempt it runs in settles as `Panicked`, without handling its issue.
 * Nothing rejects, so no unhandled rejection follows, unless the hook itself
 * throws (see `PanicRuntime.catchUnwind` in `@sekhmet/panic`).
 *
 * The vow resolves inside that boundary, so a dependent that throws is
 * reported to the runtime's hook rather than escaping as an unhandled
 * rejection.
 *
 * `repair` is called as the recovery runs, outside the boundary. A
 * synchronous throw from it (not a rejection) is a bug, and follows
 * `Recovery`'s rule for throws: it propagates in a sync chain, and reaches
 * the panic hook in an async one, where the attempt never settles.
 *
 * @template T The value of the issues it repairs
 * @template R The residue the promise fulfils with
 * @param options The repair, and the panic boundary that reports a panic
 *   and a dependent that throws
 * @returns A recovery that yields the fulfilled residue, fails with the
 *   rejection reason, or settles as `Panicked` after a panic
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap, unwrapErr } from "@sekhmet/panic/outcome/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { fromPromise, run } from "@sekhmet/issue/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const panics = definePanicRuntime();
 * const fetchRemote = fromPromise({
 * 	repair: async (path: string) => {
 * 		if (path === "app.json") return { port: 9000 };
 * 		throw "offline";
 * 	},
 * 	panics,
 * });
 *
 * assertEquals(unwrap(await wait(run(fetchRemote, "app.json"))), { port: 9000 });
 * assertEquals(unwrapErr(await wait(run(fetchRemote, "other.json"))), "offline");
 * ```
 *
 * @example
 * ```ts
 * import { assertEquals, assertInstanceOf } from "@std/assert";
 * import { definePanicRuntime, Panic, panic } from "@sekhmet/panic";
 * import { unwrapPanicked } from "@sekhmet/panic/outcome/mini";
 * import { fromPromise, run } from "@sekhmet/issue/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const panics = definePanicRuntime();
 * const reported: unknown[] = [];
 * panics.setHook(({ payload }) => reported.push(payload));
 * const fetchRemote = fromPromise({
 * 	repair: async (_: string): Promise<number> => panic({ message: "bad cache", cause: null }),
 * 	panics,
 * });
 *
 * const payload = unwrapPanicked(await wait(run(fetchRemote, "app.json")));
 *
 * assertInstanceOf(payload, Panic); // settled as Panicked, not as an Err
 * assertEquals(reported, [payload]); // and reported once
 * ```
 */
export function fromPromise<T, R>(
	options: FromPromiseOptions<T, R>,
): Recovery<T, R, unknown> {
	const { repair, panics } = options;

	return new Recovery<T, R, unknown>((value) => {
		// Called outside the boundary: a synchronous throw is a bug that propagates
		const repaired = repair(value);
		const caught = panics.catchUnwind(() => {
			return repaired.then(Ok<R, unknown>, (reason: unknown) => {
				// A panic unwinds to the boundary, which reports it as Panicked
				if (reason instanceof Panic) throw reason;
				return Err<R, unknown>(reason);
			});
		});

		return map(caught, fromCaught);
	});
}
