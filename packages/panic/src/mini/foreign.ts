/**
 * The `Panic` a boundary wraps a foreign throw in: a throw of anything but a
 * `Panic`. The wrapper is what the boundary reports and what travels, so even
 * a thrown primitive has an identity to report once by.
 *
 * @module
 */

import { Panic } from "./core.ts";
import { describeThrown, isObjectLike } from "./thrown.ts";

/**
 * The panic a caught value is: itself when it is a `Panic`, otherwise a new
 * wrapper around it. Each foreign throw is its own panic, even of a value
 * thrown before.
 */
export function asPanic(thrown: unknown): Panic<unknown> {
	return isPanic(thrown) ? thrown : new ForeignPanic(thrown);
}

/**
 * What a foreign throw's report should print after its text, since the text
 * can't show it: a thrown object with no stack of its own.
 */
export function unshownCauseOf(
	payload: unknown,
): { readonly cause: object } | undefined {
	if (!ForeignPanic.is(payload)) return undefined;
	const { cause } = payload;
	if (!isObjectLike(cause)) return undefined;
	return describeThrown(cause).frames === undefined ? { cause } : undefined;
}

/**
 * Whether this copy's `Panic` (or a subclass) built `value`. Its getter reads
 * a private field, so it runs no Proxy trap and no look-alike passes.
 */
function isPanic(value: unknown): value is Panic<unknown> {
	try {
		Reflect.get(Panic.prototype, "id", value);
		return true;
	} catch {
		return false;
	}
}

/**
 * A foreign throw's wrapper. Its message names the thrown value and its stack
 * is the value's own, so a report shows where the throw was, not where the
 * boundary is. Its `cause` is an own property, as a plain `Error`'s is, so
 * the console prints it.
 */
class ForeignPanic extends Panic<unknown> {
	constructor(thrown: unknown) {
		const { message, frames } = describeThrown(thrown);
		super({ name: "Foreign", message, cause: thrown });

		define({ on: this, key: "cause", value: thrown });
		if (frames !== undefined) {
			const stack = `${this.name}: ${message}\n${frames}`;
			define({ on: this, key: "stack", value: stack });
		}
	}

	#brand = true;

	static is(value: unknown): value is ForeignPanic {
		return isObjectLike(value) && #brand in value;
	}
}

/** Defines a property as `Error`'s constructor does: own and non-enumerable. */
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
