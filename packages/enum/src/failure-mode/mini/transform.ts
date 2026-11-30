/**
 * Transforming a failure mode: `map` (both sides), `mapFailedOpen`, `mapFailedClosed`,
 * collapsing it with `failureMode`, and looking at one side (`inspectFailedOpen`,
 * `inspectFailedClosed`).
 *
 * @module
 */

import { match } from "@/src/core/mini/exit.ts";
import { inspectIsolated } from "@/src/core/mini/isolate.ts";
import { FailedClosed, FailedOpen, type FailureMode } from "./core.ts";

/**
 * Maps the details of a failure mode whose sides share a type, keeping the
 * variant, as `Either`'s `map` does: neither side is the success, so `map`
 * maps both (owner, 2026-11-29).
 *
 * In main, this is a method of a `FailureMode<T, T>` alone: TypeScript
 * widens `FailureMode<O, C>` to `FailureMode<O | C, O | C>`, so `mapping`
 * must accept both sides' details.
 *
 * @template T The details on either side
 * @template U The mapped details
 * @param self A failure mode whose sides share a type
 * @param mapping Transforms the details
 * @returns The mapped details, in the variant the original was in
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type FailureMode, FailedClosed, FailedOpen, map } from "@sekhmet/enum/failure-mode/mini";
 *
 * const open: FailureMode<string, string> = FailedOpen("cache");
 * const closed: FailureMode<string, string> = FailedClosed("503");
 *
 * assertEquals(map(open, (s) => s.length), FailedOpen(5));
 * assertEquals(map(closed, (s) => s.length), FailedClosed(3));
 * ```
 */
export function map<T, U>(
	self: FailureMode<T, T>,
	mapping: (details: T) => U,
): FailureMode<U, U> {
	return match(self)({
		FailedOpen: (details): FailureMode<U, U> => FailedOpen(mapping(details)),
		FailedClosed: (details): FailureMode<U, U> => {
			return FailedClosed(mapping(details));
		},
	});
}

/**
 * Maps the details of failing open, leaving a `FailedClosed` unchanged.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @template P The mapped details
 * @param self The failure mode to map
 * @param mapping Transforms the details
 * @returns `FailedOpen(mapping(details))`, or the `FailedClosed` unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedOpen, mapFailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(mapFailedOpen(FailedOpen("cache"), (s) => s.length), FailedOpen(5));
 * ```
 */
export function mapFailedOpen<O, C, P>(
	self: FailureMode<O, C>,
	mapping: (details: O) => P,
): FailureMode<P, C> {
	return match(self)({
		FailedOpen: (details) => FailedOpen(mapping(details)),
		FailedClosed,
	});
}

/**
 * Maps the details of failing closed, leaving a `FailedOpen` unchanged.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @template Q The mapped details
 * @param self The failure mode to map
 * @param mapping Transforms the details
 * @returns `FailedClosed(mapping(details))`, or the `FailedOpen` unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, mapFailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * assertEquals(mapFailedClosed(FailedClosed(503), (s) => `HTTP ${s}`), FailedClosed("HTTP 503"));
 * ```
 */
export function mapFailedClosed<O, C, Q>(
	self: FailureMode<O, C>,
	mapping: (details: C) => Q,
): FailureMode<O, Q> {
	return match(self)({
		FailedOpen,
		FailedClosed: (details) => FailedClosed(mapping(details)),
	});
}

/**
 * Collapses a failure mode to one value by applying the function for its side.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @template T The type both functions return
 * @param self The failure mode to collapse
 * @param handlers `onOpen` handles failing open, `onClosed` failing closed
 * @returns `onOpen(details)` or `onClosed(details)`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, type FailureMode, failureMode } from "@sekhmet/enum/failure-mode/mini";
 *
 * const blocked: FailureMode<string, number> = FailedClosed(503);
 * const status = failureMode(blocked, {
 * 	onOpen: () => 200,
 * 	onClosed: (code) => code,
 * });
 * assertEquals(status, 503);
 * ```
 */
export function failureMode<O, C, T>(
	self: FailureMode<O, C>,
	handlers: {
		readonly onOpen: (details: O) => T;
		readonly onClosed: (details: C) => T;
	},
): T {
	return match(self)({
		FailedOpen: handlers.onOpen,
		FailedClosed: handlers.onClosed,
	});
}

/**
 * Calls `inspector` with the details if the guard failed open, and returns
 * the failure mode unchanged.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to inspect
 * @param inspector Called with the details of failing open
 * @returns The failure mode, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedOpen, inspectFailedOpen } from "@sekhmet/enum/failure-mode/mini";
 *
 * const seen: string[] = [];
 * inspectFailedOpen(FailedOpen("cache"), (details) => seen.push(details));
 * assertEquals(seen, ["cache"]);
 * ```
 */
export function inspectFailedOpen<O, C>(
	self: FailureMode<O, C>,
	inspector: (details: O) => void,
): FailureMode<O, C> {
	inspectIsolated(self, "FailedOpen", inspector);

	return self;
}

/**
 * Calls `inspector` with the details if the guard failed closed, and returns
 * the failure mode unchanged.
 *
 * @template O The details of failing open
 * @template C The details of failing closed
 * @param self The failure mode to inspect
 * @param inspector Called with the details of failing closed
 * @returns The failure mode, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { FailedClosed, inspectFailedClosed } from "@sekhmet/enum/failure-mode/mini";
 *
 * const seen: number[] = [];
 * inspectFailedClosed(FailedClosed(503), (status) => seen.push(status));
 * assertEquals(seen, [503]);
 * ```
 */
export function inspectFailedClosed<O, C>(
	self: FailureMode<O, C>,
	inspector: (details: C) => void,
): FailureMode<O, C> {
	inspectIsolated(self, "FailedClosed", inspector);

	return self;
}
