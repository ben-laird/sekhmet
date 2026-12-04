/**
 * Describing any value as text, for a panic's message, without ever throwing.
 * A JavaScript caller can hand over a Symbol or a hostile object where a
 * string is typed, so a message built from a runtime value goes through
 * {@linkcode describeThrown}.
 *
 * @module
 */

import { readThrown } from "./thrown.ts";

/**
 * Describes any value as one piece of text, and never throws. It is how a
 * panic names what it was handed: the default hook, `asPanic` and the panics
 * this package raises all describe values with it.
 *
 * - An error-like object (one with a string `message`) reads as its name and
 *   message, such as `TypeError: boom`.
 * - Any other object reads as its tag, such as `[object Object]`, without
 *   calling its `toString` or `valueOf`.
 * - A primitive reads as `String(value)` (a Symbol as `Symbol(description)`),
 *   and the empty string as `an empty string`.
 *
 * Reads that throw are survived: a Proxy whose traps throw, a revoked Proxy,
 * a throwing getter, `toString` or `Symbol.toStringTag`, and an object with a
 * null prototype each still give text (`an unreadable object` when nothing
 * can be read).
 *
 * @param thrown The value to describe, of any type
 * @returns The value's text: never empty, and never a throw
 *
 * @example
 * ```ts
 * import { describeThrown } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(describeThrown(new TypeError("boom")), "TypeError: boom");
 * assertEquals(describeThrown(Symbol("port")), "Symbol(port)");
 *
 * const { proxy, revoke } = Proxy.revocable({}, {});
 * revoke();
 * assertEquals(describeThrown(proxy), "an unreadable object");
 * ```
 */
export function describeThrown(thrown: unknown): string {
	return readThrown(thrown).message;
}
