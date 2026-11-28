/**
 * The {@linkcode Checkout} class and its `CheckedOut`, `Cancelled`,
 * `Refused` and `Panicked` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Lifetime } from "@sekhmet/lifetime";

/**
 * The variants of a {@linkcode Checkout}, for type-level work on them.
 *
 * @template T The type of the pooled resource
 * @template C The cause the pool, its resources and its guards end with
 * @template R The reason a cancelled checkout carries
 */
type Variants<T, C, R> = Split<{
	/** The checkout got a resource: the guard holds it until it ends. */
	CheckedOut: [guard: Lifetime<T, C>];
	/** The checkout's signal dispatched first: it left the queue with this reason. */
	Cancelled: [reason: R];
	/** The pool had started ending, with this cause, so it handed nothing out. */
	Refused: [cause: C];
	/** Starting a new resource panicked; the panic was reported once. */
	Panicked: [payload: unknown];
}>;

export type { Variants as CheckoutVariants };

/**
 * How a pool checkout settled: `CheckedOut(guard)`, `Cancelled(reason)`,
 * `Refused(cause)` or `Panicked(payload)`. A checkout never settles any
 * other way, and never hangs once its signal dispatches or the pool starts
 * ending.
 *
 * It is invariant in `C`, since the guard it holds is a `Lifetime` that
 * ends with a `C`.
 *
 * @template T The type of the pooled resource
 * @template C The cause the pool, its resources and its guards end with
 * @template R The reason a cancelled checkout carries (`never` when the
 *   checkout had no signal)
 *
 * @example
 * ```ts
 * import { match } from "@sekhmet/enum/core/mini";
 * import { type Checkout, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const settled: Checkout<string, string, never> = Refused("shutdown");
 * const line = match(settled)({
 * 	CheckedOut: () => "got a connection",
 * 	Cancelled: () => "gave up",
 * 	Refused: (cause) => `pool ended: ${cause}`,
 * 	Panicked: () => "connecting panicked",
 * });
 *
 * assertEquals(line, "pool ended: shutdown");
 * ```
 */
export class Checkout<out T, C, out R = never> extends Enum<
	Variants<T, C, R>
> {}

/**
 * A checkout that got a resource.
 *
 * @template T The type of the pooled resource
 * @template C The cause the guard ends with
 * @template R The reason a cancelled checkout would carry (defaults to never)
 * @param guard The guard holding the resource until it ends
 * @returns The `CheckedOut` checkout
 *
 * @example
 * ```ts
 * import { Lifetime } from "@sekhmet/lifetime";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { CheckedOut, isCheckedOut } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const guard = new Lifetime<string, string>({
 * 	value: "conn",
 * 	panics: definePanicRuntime(),
 * });
 * assertEquals(isCheckedOut(CheckedOut(guard)), true);
 * ```
 */
export function CheckedOut<T, C, R = never>(
	guard: Lifetime<T, C>,
): Checkout<T, C, R> {
	return new Checkout<T, C, R>("CheckedOut", guard);
}

/**
 * A checkout whose signal dispatched before it got a resource.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason it carries
 * @param reason The signal's value
 * @returns The `Cancelled` checkout
 *
 * @example
 * ```ts
 * import { Cancelled, isCancelled } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isCancelled(Cancelled("timed out")), true);
 * ```
 */
export function Cancelled<T = never, C = never, R = unknown>(
	reason: R,
): Checkout<T, C, R> {
	return new Checkout<T, C, R>("Cancelled", reason);
}

/**
 * A checkout the pool refused, since it had started ending.
 *
 * @template T The type of the pooled resource
 * @template C The cause the pool ended with
 * @template R The reason a cancelled checkout would carry (defaults to never)
 * @param cause The cause the pool ended with
 * @returns The `Refused` checkout
 *
 * @example
 * ```ts
 * import { isRefused, Refused } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isRefused(Refused("shutdown")), true);
 * ```
 */
export function Refused<T = never, C = unknown, R = never>(
	cause: C,
): Checkout<T, C, R> {
	return new Checkout<T, C, R>("Refused", cause);
}

/**
 * A checkout whose new resource panicked while starting. The boundary that
 * caught the panic has reported it; this carries it on as a value.
 *
 * @template T The type of the pooled resource
 * @template C The cause a guard would end with
 * @template R The reason a cancelled checkout would carry (defaults to never)
 * @param payload What the start panicked with
 * @returns The `Panicked` checkout
 *
 * @example
 * ```ts
 * import { isPanicked, Panicked } from "@sekhmet/sync/checkout/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isPanicked(Panicked(new Error("refused"))), true);
 * ```
 */
export function Panicked<T = never, C = never, R = never>(
	payload: unknown,
): Checkout<T, C, R> {
	return new Checkout<T, C, R>("Panicked", payload);
}
