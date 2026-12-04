/**
 * Getting a value out of a SetupEnd: for `Ended` and `InitPanicked`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { SetupEnd } from "./core.ts";

/**
 * Returns the cause the resource's lifetime ended with of `Ended`, or panics with `message` otherwise.
 *
 * @param self The setup end to unwrap
 * @param message The panic's message if it is not `Ended`
 * @returns The cause the resource's lifetime ended with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ended"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, expectEnded, InitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(expectEnded(Ended("done"), "must be Ended"), "done");
 * assertThrows(() => expectEnded(InitPanicked(FAILURE), "must be Ended"), Panic, "must be Ended");
 * ```
 */
export function expectEnded<C>(self: SetupEnd<C>, message: string): C {
	assertIsolated(self, "Ended", message);

	return union(self);
}

/**
 * Returns the cause the resource's lifetime ended with of `Ended`, or panics otherwise. Prefer
 * {@linkcode expectEnded}, whose message says why it should be `Ended`.
 *
 * @param self The setup end to unwrap
 * @returns The cause the resource's lifetime ended with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with message SetupEnd unwrapEnded failed!, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ended"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, unwrapEnded } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(unwrapEnded(Ended("done")), "done");
 * assertThrows(() => unwrapEnded(InitPanicked(FAILURE)), Panic, "SetupEnd unwrapEnded failed!");
 * ```
 */
export function unwrapEnded<C>(self: SetupEnd<C>): C {
	return expectEnded(self, "SetupEnd unwrapEnded failed!");
}

/**
 * Returns the cause the resource's lifetime ended with of `Ended`, or `fallback` otherwise.
 *
 * @param self The setup end to unwrap
 * @param fallback What to return if it is not `Ended`
 * @returns The cause the resource's lifetime ended with, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, type SetupEnd, unwrapEndedOr } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * const other: SetupEnd<string> = InitPanicked(FAILURE);
 * assertEquals(unwrapEndedOr(Ended("done"), "none"), "done");
 * assertEquals(unwrapEndedOr(other, "none"), "none");
 * ```
 */
export function unwrapEndedOr<C>(self: SetupEnd<C>, fallback: C): C {
	return match(self)({
		Ended: (value) => value,
		InitPanicked: () => fallback,
	});
}

/**
 * Returns the cause the resource's lifetime ended with of `Ended`, or computes a stand-in from the setup end
 * otherwise.
 *
 * @param self The setup end to unwrap
 * @param fallback Computes the stand-in from the setup end, if it is not `Ended`
 * @returns The cause the resource's lifetime ended with, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { InitPanicked, type SetupEnd, unwrapEndedOrElse } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * const other: SetupEnd<string> = InitPanicked(FAILURE);
 * assertEquals(unwrapEndedOrElse(other, () => "none"), "none");
 * ```
 */
export function unwrapEndedOrElse<C>(
	self: SetupEnd<C>,
	fallback: (other: SetupEnd<C>) => C,
): C {
	return match(self)({
		Ended: (value) => value,
		InitPanicked: () => fallback(self),
	});
}

/**
 * Returns the panic `init` panicked with of `InitPanicked`, or panics with `message` otherwise.
 *
 * @param self The setup end to unwrap
 * @param message The panic's message if it is not `InitPanicked`
 * @returns The panic `init` panicked with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["InitPanicked"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, expectInitPanicked, InitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(expectInitPanicked(InitPanicked(FAILURE), "must be InitPanicked").message, "handshake failed");
 * assertThrows(() => expectInitPanicked(Ended("done"), "must be InitPanicked"), Panic, "must be InitPanicked");
 * ```
 */
export function expectInitPanicked<C>(
	self: SetupEnd<C>,
	message: string,
): Panic<unknown> {
	assertIsolated(self, "InitPanicked", message);

	return union(self);
}

/**
 * Returns the panic `init` panicked with of `InitPanicked`, or panics otherwise. Prefer
 * {@linkcode expectInitPanicked}, whose message says why it should be `InitPanicked`.
 *
 * @param self The setup end to unwrap
 * @returns The panic `init` panicked with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with message SetupEnd unwrapInitPanicked failed!, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["InitPanicked"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, unwrapInitPanicked } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * assertEquals(unwrapInitPanicked(InitPanicked(FAILURE)).message, "handshake failed");
 * assertThrows(() => unwrapInitPanicked(Ended("done")), Panic, "SetupEnd unwrapInitPanicked failed!");
 * ```
 */
export function unwrapInitPanicked<C>(self: SetupEnd<C>): Panic<unknown> {
	return expectInitPanicked(self, "SetupEnd unwrapInitPanicked failed!");
}

/**
 * Returns the panic `init` panicked with of `InitPanicked`, or `fallback` otherwise.
 *
 * @param self The setup end to unwrap
 * @param fallback What to return if it is not `InitPanicked`
 * @returns The panic `init` panicked with, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, InitPanicked, type SetupEnd, unwrapInitPanickedOr } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const FAILURE = new Panic({ message: "handshake failed", cause: null });
 * const other: SetupEnd<string> = Ended("done");
 * assertEquals(unwrapInitPanickedOr(InitPanicked(FAILURE), new Panic({ message: "none", cause: null })).message, "handshake failed");
 * assertEquals(unwrapInitPanickedOr(other, new Panic({ message: "none", cause: null })).message, "none");
 * ```
 */
export function unwrapInitPanickedOr<C>(
	self: SetupEnd<C>,
	fallback: Panic<unknown>,
): Panic<unknown> {
	return match(self)({
		Ended: () => fallback,
		InitPanicked: (value) => value,
	});
}

/**
 * Returns the panic `init` panicked with of `InitPanicked`, or computes a stand-in from the setup end
 * otherwise.
 *
 * @param self The setup end to unwrap
 * @param fallback Computes the stand-in from the setup end, if it is not `InitPanicked`
 * @returns The panic `init` panicked with, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ended, type SetupEnd, unwrapInitPanickedOrElse } from "@sekhmet/lifetime/setup-end/mini";
 *
 * const other: SetupEnd<string> = Ended("done");
 * assertEquals(unwrapInitPanickedOrElse(other, () => new Panic({ message: "none", cause: null })).message, "none");
 * ```
 */
export function unwrapInitPanickedOrElse<C>(
	self: SetupEnd<C>,
	fallback: (other: SetupEnd<C>) => Panic<unknown>,
): Panic<unknown> {
	return match(self)({
		Ended: () => fallback(self),
		InitPanicked: (value) => value,
	});
}
