/**
 * The `FailureMode` class and its `FailedOpen` and `FailedClosed`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@/src/core/mini/core.ts";

/**
 * A guard failed and let the request through, with details `O`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed (defaults to never)
 * @param details What the guard knows about letting it through
 * @returns A FailureMode in the FailedOpen variant
 *
 * @example
 * ```ts
 * import { type FailureMode, FailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * const allowed: FailureMode<string, number> = FailedOpen("flag service down");
 * ```
 */
export function FailedOpen<O = unknown, C = never>(
	details: O,
): FailureMode<O, C> {
	return new FailureMode<O, C>("FailedOpen", details);
}

/**
 * A guard failed and blocked the request, with details `C`.
 *
 * @template O The details of failing open (defaults to never)
 * @template C The details of failing closed
 * @param details What the guard knows about blocking it
 * @returns A FailureMode in the FailedClosed variant
 *
 * @example
 * ```ts
 * import { type FailureMode, FailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * ```
 */
export function FailedClosed<O = never, C = unknown>(
	details: C,
): FailureMode<O, C> {
	return new FailureMode<O, C>("FailedClosed", details);
}

/**
 * The variant structure of a FailureMode: `FailedOpen` holds an `O`,
 * `FailedClosed` a `C`.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 */
type Variants<O, C> = Split<{
	FailedOpen: [details: O];
	FailedClosed: [details: C];
}>;

/**
 * The variant structure of a FailureMode, for advanced type manipulations.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 */
export type { Variants as FailureModeVariants };

/**
 * The decision a guard makes when it fails: `FailedOpen(O)` lets the request
 * through, `FailedClosed(C)` blocks it. A circuit breaker that is open, an
 * auth check that can't reach its server, a feature flag whose service is
 * down and a rate limiter all make it.
 *
 * It records which mode a guard failed into, not what caused the failure:
 * the FMEA sense of "failure mode" (a way a component can fail) is
 * different.
 *
 * Shaped like `Either`, since neither side is an error, but with its own
 * variants, so every `match` and guard says what the decision means;
 * `toEither` and `fromEither` convert, with `FailedOpen` on the left.
 *
 * "Open" means opposite things in two industry terms, and both are kept:
 * failing **open** lets the call through (the security sense), while an
 * **open** circuit breaker blocks calls (the electrical sense). An open
 * breaker answers `FailedClosed` when its policy blocks the call.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type FailureMode, FailedClosed, FailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * const onAuthOutage = (route: string): FailureMode<string, number> =>
 * 	route.startsWith("/public") ? FailedOpen(route) : FailedClosed(503);
 *
 * const answer = (mode: FailureMode<string, number>): string =>
 * 	match(mode)({
 * 		FailedOpen: (route) => `serving ${route} anyway`,
 * 		FailedClosed: (status) => `status ${status}`,
 * 	});
 *
 * assertEquals(answer(onAuthOutage("/public/logo.png")), "serving /public/logo.png anyway");
 * assertEquals(answer(onAuthOutage("/admin")), "status 503");
 * ```
 */
export class FailureMode<out O, out C> extends Enum<Variants<O, C>> {}
