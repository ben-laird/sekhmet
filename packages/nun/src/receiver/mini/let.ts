/**
 * The escape hatch: `let`, which hands a receiver to a function, so a
 * combinator of your own joins a chain of methods.
 *
 * @module
 */

import type { Receiver } from "./core.ts";

/**
 * Hands the receiver to `fn` and returns what it returns, so a combinator
 * written in user code joins a method chain:
 * `receiver.map(f).let(stamp({ scheduler }))`. It is exported as `let`,
 * which can't be a binding's name, so a mini import renames it:
 * `import { let as apply } from "@sekhmet/nun/receiver/mini"`.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @template U What `fn` returns
 * @param self The receiver
 * @param fn What to apply to it
 * @returns What `fn` returned
 */
function letIn<T, E, U>(
	self: Receiver<T, E>,
	fn: (receiver: Receiver<T, E>) => U,
): U {
	return fn(self);
}

export { letIn as let };
