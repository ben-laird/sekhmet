/**
 * Getting a value out of a Phase: for `Alive`, `Ending` and `Ended`, `expect…` and
 * `unwrap…` return what it holds and panic otherwise, and `unwrap…Or` and
 * `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, match, union } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { EndFailure, Phase } from "./core.ts";

/**
 * Returns the value it holds of `Alive`, or panics with `message` otherwise.
 *
 * @param self The phase to unwrap
 * @param message The panic's message if it is not `Alive`
 * @returns The value it holds
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Alive"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Alive, Ending, expectAlive } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(expectAlive(Alive(5432), "must be Alive"), 5432);
 * assertThrows(() => expectAlive(Ending("shutdown"), "must be Alive"), Panic, "must be Alive");
 * ```
 */
export function expectAlive<T, C>(self: Phase<T, C>, message: string): T {
	assertIsolated(self, "Alive", message);

	return union(self);
}

/**
 * Returns the value it holds of `Alive`, or panics otherwise. Prefer
 * {@linkcode expectAlive}, whose message says why it should be `Alive`.
 *
 * @param self The phase to unwrap
 * @returns The value it holds
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with message Phase unwrapAlive failed!, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Alive"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Alive, Ending, unwrapAlive } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(unwrapAlive(Alive(5432)), 5432);
 * assertThrows(() => unwrapAlive(Ending("shutdown")), Panic, "Phase unwrapAlive failed!");
 * ```
 */
export function unwrapAlive<T, C>(self: Phase<T, C>): T {
	return expectAlive(self, "Phase unwrapAlive failed!");
}

/**
 * Returns the value it holds of `Alive`, or `fallback` otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback What to return if it is not `Alive`
 * @returns The value it holds, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Alive, Ending, type Phase, unwrapAliveOr } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Ending("shutdown");
 * assertEquals(unwrapAliveOr(Alive(5432), 0), 5432);
 * assertEquals(unwrapAliveOr(other, 0), 0);
 * ```
 */
export function unwrapAliveOr<T, C>(self: Phase<T, C>, fallback: T): T {
	return match(self)({
		Alive: (value) => value,
		Ending: () => fallback,
		Ended: () => fallback,
	});
}

/**
 * Returns the value it holds of `Alive`, or computes a stand-in from the phase
 * otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback Computes the stand-in from the phase, if it is not `Alive`
 * @returns The value it holds, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ending, type Phase, unwrapAliveOrElse } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Ending("shutdown");
 * assertEquals(unwrapAliveOrElse(other, () => 0), 0);
 * ```
 */
export function unwrapAliveOrElse<T, C>(
	self: Phase<T, C>,
	fallback: (other: Phase<T, C>) => T,
): T {
	return match(self)({
		Alive: (value) => value,
		Ending: () => fallback(self),
		Ended: () => fallback(self),
	});
}

/**
 * Returns the cause it is ending with of `Ending`, or panics with `message` otherwise.
 *
 * @param self The phase to unwrap
 * @param message The panic's message if it is not `Ending`
 * @returns The cause it is ending with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ending"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, Ending, expectEnding } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(expectEnding(Ending("shutdown"), "must be Ending"), "shutdown");
 * assertThrows(() => expectEnding(Ended(Ok("done")), "must be Ending"), Panic, "must be Ending");
 * ```
 */
export function expectEnding<T, C>(self: Phase<T, C>, message: string): C {
	assertIsolated(self, "Ending", message);

	return union(self);
}

/**
 * Returns the cause it is ending with of `Ending`, or panics otherwise. Prefer
 * {@linkcode expectEnding}, whose message says why it should be `Ending`.
 *
 * @param self The phase to unwrap
 * @returns The cause it is ending with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with message Phase unwrapEnding failed!, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ending"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, Ending, unwrapEnding } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(unwrapEnding(Ending("shutdown")), "shutdown");
 * assertThrows(() => unwrapEnding(Ended(Ok("done"))), Panic, "Phase unwrapEnding failed!");
 * ```
 */
export function unwrapEnding<T, C>(self: Phase<T, C>): C {
	return expectEnding(self, "Phase unwrapEnding failed!");
}

/**
 * Returns the cause it is ending with of `Ending`, or `fallback` otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback What to return if it is not `Ending`
 * @returns The cause it is ending with, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, Ending, type Phase, unwrapEndingOr } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Ended(Ok("done"));
 * assertEquals(unwrapEndingOr(Ending("shutdown"), "none"), "shutdown");
 * assertEquals(unwrapEndingOr(other, "none"), "none");
 * ```
 */
export function unwrapEndingOr<T, C>(self: Phase<T, C>, fallback: C): C {
	return match(self)({
		Alive: () => fallback,
		Ending: (value) => value,
		Ended: () => fallback,
	});
}

/**
 * Returns the cause it is ending with of `Ending`, or computes a stand-in from the phase
 * otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback Computes the stand-in from the phase, if it is not `Ending`
 * @returns The cause it is ending with, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ended, type Phase, unwrapEndingOrElse } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Ended(Ok("done"));
 * assertEquals(unwrapEndingOrElse(other, () => "none"), "none");
 * ```
 */
export function unwrapEndingOrElse<T, C>(
	self: Phase<T, C>,
	fallback: (other: Phase<T, C>) => C,
): C {
	return match(self)({
		Alive: () => fallback(self),
		Ending: (value) => value,
		Ended: () => fallback(self),
	});
}

/**
 * Returns the report its teardown ended with of `Ended`, or panics with `message` otherwise.
 *
 * @param self The phase to unwrap
 * @param message The panic's message if it is not `Ended`
 * @returns The report its teardown ended with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ended"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, Ended, expectEnded } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(union(expectEnded(Ended(Ok("done")), "must be Ended")), "done");
 * assertThrows(() => expectEnded(Alive(5432), "must be Ended"), Panic, "must be Ended");
 * ```
 */
export function expectEnded<T, C>(
	self: Phase<T, C>,
	message: string,
): Result<C, EndFailure<C>> {
	assertIsolated(self, "Ended", message);

	return union(self);
}

/**
 * Returns the report its teardown ended with of `Ended`, or panics otherwise. Prefer
 * {@linkcode expectEnded}, whose message says why it should be `Ended`.
 *
 * @param self The phase to unwrap
 * @returns The report its teardown ended with
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with message Phase unwrapEnded failed!, and as its cause an `enum/UnexpectedVariant` issue whose value is `{ expected: ["Ended"], actual: self }` (and `cause`, the payload found, when it holds one)
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic/mini";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, Ended, unwrapEnded } from "@sekhmet/lifetime/phase/mini";
 *
 * assertEquals(union(unwrapEnded(Ended(Ok("done")))), "done");
 * assertThrows(() => unwrapEnded(Alive(5432)), Panic, "Phase unwrapEnded failed!");
 * ```
 */
export function unwrapEnded<T, C>(self: Phase<T, C>): Result<C, EndFailure<C>> {
	return expectEnded(self, "Phase unwrapEnded failed!");
}

/**
 * Returns the report its teardown ended with of `Ended`, or `fallback` otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback What to return if it is not `Ended`
 * @returns The report its teardown ended with, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, Ended, type Phase, unwrapEndedOr } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Alive(5432);
 * assertEquals(union(unwrapEndedOr(Ended(Ok("done")), Ok("none"))), "done");
 * assertEquals(union(unwrapEndedOr(other, Ok("none"))), "none");
 * ```
 */
export function unwrapEndedOr<T, C>(
	self: Phase<T, C>,
	fallback: Result<C, EndFailure<C>>,
): Result<C, EndFailure<C>> {
	return match(self)({
		Alive: () => fallback,
		Ending: () => fallback,
		Ended: (value) => value,
	});
}

/**
 * Returns the report its teardown ended with of `Ended`, or computes a stand-in from the phase
 * otherwise.
 *
 * @param self The phase to unwrap
 * @param fallback Computes the stand-in from the phase, if it is not `Ended`
 * @returns The report its teardown ended with, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Alive, type Phase, unwrapEndedOrElse } from "@sekhmet/lifetime/phase/mini";
 *
 * const other: Phase<number, string> = Alive(5432);
 * assertEquals(union(unwrapEndedOrElse(other, () => Ok("none"))), "none");
 * ```
 */
export function unwrapEndedOrElse<T, C>(
	self: Phase<T, C>,
	fallback: (other: Phase<T, C>) => Result<C, EndFailure<C>>,
): Result<C, EndFailure<C>> {
	return match(self)({
		Alive: () => fallback(self),
		Ending: () => fallback(self),
		Ended: (value) => value,
	});
}
