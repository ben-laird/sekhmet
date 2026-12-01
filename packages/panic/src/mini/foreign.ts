/**
 * The `Panic` a foreign throw is wrapped in: a throw of anything but a
 * `Panic`. A boundary wraps one when it catches it, and the wrapper is what
 * it reports and what travels, so even a thrown primitive has an identity to
 * report once by.
 *
 * @module
 */

import { Panic } from "./core.ts";
import { describeThrown, isPanic } from "./thrown.ts";

/** Options for {@linkcode asPanic}. */
export interface AsPanicOptions {
	/** What was thrown, or what a promise rejected with. */
	readonly thrown: unknown;
	/** The wrapper's name, shown as `Panic (name)`: `Foreign` by default. */
	readonly name?: string;
}

/**
 * The panic a thrown value is: itself when it is a `Panic` (as `instanceof
 * Panic` says, so one from another copy of `@sekhmet/primordials` too),
 * otherwise a new wrapper around it, its `cause`. A boundary does this to whatever it
 * catches, as `Panic (Foreign)`; call it inside one to give the wrapper a
 * name of your own, then throw the result.
 *
 * The wrapper's message names the thrown value, and its stack holds that
 * value's own frames, so a report shows where the throw was. A value that
 * can't be read (a throwing getter or Proxy trap) is wrapped all the same.
 * Each call on a foreign value makes a new panic: it is a runtime that
 * remembers the wrappers its boundaries make, and it never sees this one's.
 *
 * @param options What was thrown, and the wrapper's name
 * @returns `thrown` itself if it is a `Panic`, otherwise its wrapper
 *
 * @example
 * ```ts
 * import { asPanic } from "@sekhmet/panic/mini";
 * import { assertEquals, assertStrictEquals } from "@std/assert";
 *
 * const thrown = new TypeError("socket closed");
 * const wrapped = asPanic({ thrown, name: "CleanupFailed" });
 *
 * assertEquals(wrapped.name, "Panic (CleanupFailed)");
 * assertEquals(wrapped.message, "TypeError: socket closed");
 * assertStrictEquals(wrapped.cause, thrown);
 *
 * // A Panic is never wrapped
 * assertStrictEquals(asPanic({ thrown: wrapped }), wrapped);
 * ```
 */
export function asPanic({
	thrown,
	name = "Foreign",
}: AsPanicOptions): Panic<unknown> {
	if (isPanic(thrown)) return thrown;

	const { message, frames } = describeThrown(thrown);
	const wrapper = new Panic<unknown>({ name, message, cause: thrown });
	define({ on: wrapper, key: "cause", value: thrown });
	if (frames !== undefined) {
		const stack = `${wrapper.name}: ${message}\n${frames}`;
		define({ on: wrapper, key: "stack", value: stack });
	}

	return wrapper;
}

/**
 * Defines a property as `Error`'s constructor does, own and non-enumerable,
 * so the console prints a wrapper's `cause` as it does a plain `Error`'s.
 */
function define({
	on,
	key,
	value,
}: {
	readonly on: Error;
	readonly key: "cause" | "stack";
	readonly value: unknown;
}): void {
	Object.defineProperty(on, key, {
		value,
		writable: true,
		enumerable: false,
		configurable: true,
	});
}
