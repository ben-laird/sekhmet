/**
 * Getting a payload out of an outcome: for each variant that holds one
 * (`Succeeded`, `Failed` and `Blocked`), `expect…` and `unwrap…` return it
 * and panic otherwise, and `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type { JobEnd } from "./core.ts";

/**
 * Returns the value if the outcome is `Succeeded`, or panics with `message`
 * otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param message The panic's message if it is not `Succeeded`
 * @returns The value
 * @throws {Panic} With `message`, and the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectSucceeded, Failed, Succeeded } from "@sekhmet/job/end/mini";
 *
 * assertEquals(expectSucceeded(Succeeded("dist"), "must be Succeeded"), "dist");
 * assertThrows(() => expectSucceeded(Failed<string>("boom"), "must be Succeeded"), Error, "must be Succeeded");
 * ```
 */
export function expectSucceeded<T>(self: JobEnd<T>, message: string): T {
	return match(self)({
		Succeeded: (held) => held,
		Failed: () => panic({ message, cause: self }),
		Skipped: () => panic({ message, cause: self }),
		Blocked: () => panic({ message, cause: self }),
		Cancelled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the value if the outcome is `Succeeded`, or panics otherwise.
 * Prefer {@linkcode expectSucceeded}, whose message says why it should be
 * `Succeeded`.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @returns The value
 * @throws {Panic} JobEnd unwrapSucceeded failed!, with the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Failed, Succeeded, unwrapSucceeded } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapSucceeded(Succeeded("dist")), "dist");
 * assertThrows(() => unwrapSucceeded(Failed<string>("boom")), Error, "JobEnd unwrapSucceeded failed!");
 * ```
 */
export function unwrapSucceeded<T>(self: JobEnd<T>): T {
	return expectSucceeded(self, "JobEnd unwrapSucceeded failed!");
}

/**
 * Returns the value if the outcome is `Succeeded`, or `fallback` otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback What to return if it is not `Succeeded`
 * @returns The value, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, unwrapSucceededOr } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapSucceededOr(Failed<string>("boom"), "none"), "none");
 * ```
 */
export function unwrapSucceededOr<T>(self: JobEnd<T>, fallback: T): T {
	return match(self)({
		Succeeded: (held) => held,
		Failed: () => fallback,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns the value if the outcome is `Succeeded`, or computes it from the
 * outcome otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback Computes what to return from the outcome, if it is not `Succeeded`
 * @returns The value, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Failed, unwrapSucceededOrElse } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapSucceededOrElse(Failed<string>("boom"), () => "none"), "none");
 * ```
 */
export function unwrapSucceededOrElse<T>(
	self: JobEnd<T>,
	fallback: (other: JobEnd<T>) => T,
): T {
	return match(self)({
		Succeeded: (held) => held,
		Failed: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns what the body threw if the outcome is `Failed`, or panics with `message`
 * otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param message The panic's message if it is not `Failed`
 * @returns What the body threw
 * @throws {Panic} With `message`, and the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { expectFailed, Failed, Succeeded } from "@sekhmet/job/end/mini";
 *
 * assertEquals(expectFailed(Failed("boom"), "must be Failed"), "boom");
 * assertThrows(() => expectFailed(Succeeded("dist"), "must be Failed"), Error, "must be Failed");
 * ```
 */
export function expectFailed<T>(self: JobEnd<T>, message: string): unknown {
	return match(self)({
		Succeeded: () => panic({ message, cause: self }),
		Failed: (held) => held,
		Skipped: () => panic({ message, cause: self }),
		Blocked: () => panic({ message, cause: self }),
		Cancelled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns what the body threw if the outcome is `Failed`, or panics otherwise.
 * Prefer {@linkcode expectFailed}, whose message says why it should be
 * `Failed`.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @returns What the body threw
 * @throws {Panic} JobEnd unwrapFailed failed!, with the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Failed, Succeeded, unwrapFailed } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapFailed(Failed("boom")), "boom");
 * assertThrows(() => unwrapFailed(Succeeded("dist")), Error, "JobEnd unwrapFailed failed!");
 * ```
 */
export function unwrapFailed<T>(self: JobEnd<T>): unknown {
	return expectFailed(self, "JobEnd unwrapFailed failed!");
}

/**
 * Returns what the body threw if the outcome is `Failed`, or `fallback` otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback What to return if it is not `Failed`
 * @returns What the body threw, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded, unwrapFailedOr } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapFailedOr(Succeeded("dist"), "none"), "none");
 * ```
 */
export function unwrapFailedOr<T>(self: JobEnd<T>, fallback: unknown): unknown {
	return match(self)({
		Succeeded: () => fallback,
		Failed: (held) => held,
		Skipped: () => fallback,
		Blocked: () => fallback,
		Cancelled: () => fallback,
	});
}

/**
 * Returns what the body threw if the outcome is `Failed`, or computes it from the
 * outcome otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback Computes what to return from the outcome, if it is not `Failed`
 * @returns What the body threw, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded, unwrapFailedOrElse } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapFailedOrElse(Succeeded("dist"), () => "none"), "none");
 * ```
 */
export function unwrapFailedOrElse<T>(
	self: JobEnd<T>,
	fallback: (other: JobEnd<T>) => unknown,
): unknown {
	return match(self)({
		Succeeded: () => fallback(self),
		Failed: (held) => held,
		Skipped: () => fallback(self),
		Blocked: () => fallback(self),
		Cancelled: () => fallback(self),
	});
}

/**
 * Returns the needs that blocked it if the outcome is `Blocked`, or panics with `message`
 * otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param message The panic's message if it is not `Blocked`
 * @returns The needs that blocked it
 * @throws {Panic} With `message`, and the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Blocked, expectBlocked, Succeeded } from "@sekhmet/job/end/mini";
 *
 * assertEquals(expectBlocked(Blocked(["lint"]), "must be Blocked"), ["lint"]);
 * assertThrows(() => expectBlocked(Succeeded("dist"), "must be Blocked"), Error, "must be Blocked");
 * ```
 */
export function expectBlocked<T>(
	self: JobEnd<T>,
	message: string,
): readonly string[] {
	return match(self)({
		Succeeded: () => panic({ message, cause: self }),
		Failed: () => panic({ message, cause: self }),
		Skipped: () => panic({ message, cause: self }),
		Blocked: (held) => held,
		Cancelled: () => panic({ message, cause: self }),
	});
}

/**
 * Returns the needs that blocked it if the outcome is `Blocked`, or panics otherwise.
 * Prefer {@linkcode expectBlocked}, whose message says why it should be
 * `Blocked`.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @returns The needs that blocked it
 * @throws {Panic} JobEnd unwrapBlocked failed!, with the outcome as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Blocked, Succeeded, unwrapBlocked } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapBlocked(Blocked(["lint"])), ["lint"]);
 * assertThrows(() => unwrapBlocked(Succeeded("dist")), Error, "JobEnd unwrapBlocked failed!");
 * ```
 */
export function unwrapBlocked<T>(self: JobEnd<T>): readonly string[] {
	return expectBlocked(self, "JobEnd unwrapBlocked failed!");
}

/**
 * Returns the needs that blocked it if the outcome is `Blocked`, or `fallback` otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback What to return if it is not `Blocked`
 * @returns The needs that blocked it, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded, unwrapBlockedOr } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapBlockedOr(Succeeded("dist"), []), []);
 * ```
 */
export function unwrapBlockedOr<T>(
	self: JobEnd<T>,
	fallback: readonly string[],
): readonly string[] {
	return match(self)({
		Succeeded: () => fallback,
		Failed: () => fallback,
		Skipped: () => fallback,
		Blocked: (held) => held,
		Cancelled: () => fallback,
	});
}

/**
 * Returns the needs that blocked it if the outcome is `Blocked`, or computes it from the
 * outcome otherwise.
 *
 * @template T What a succeeded job returned
 * @param self The outcome to unwrap
 * @param fallback Computes what to return from the outcome, if it is not `Blocked`
 * @returns The needs that blocked it, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Succeeded, unwrapBlockedOrElse } from "@sekhmet/job/end/mini";
 *
 * assertEquals(unwrapBlockedOrElse(Succeeded("dist"), () => []), []);
 * ```
 */
export function unwrapBlockedOrElse<T>(
	self: JobEnd<T>,
	fallback: (other: JobEnd<T>) => readonly string[],
): readonly string[] {
	return match(self)({
		Succeeded: () => fallback(self),
		Failed: () => fallback(self),
		Skipped: () => fallback(self),
		Blocked: (held) => held,
		Cancelled: () => fallback(self),
	});
}
