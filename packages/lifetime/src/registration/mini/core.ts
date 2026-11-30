/**
 * What registering a cleanup did, as a mini enum: the
 * {@linkcode Registration} class and its `Registered`, `DuringEnd` and
 * `AfterEnd` constructors. Lifetime hands out the main `Registration`,
 * generated from this one.
 *
 * @module
 */

import type { Unsubscribe } from "@sekhmet/dispatch";
import { Enum, type Split } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/panic/mini";
import type { Vow } from "@sekhmet/vow/mini";

/** The variants of {@linkcode Registration}. */
type Variants = Split<{
	/** It runs when the lifetime ends, unless `unregister` removes it first. */
	Registered: [unregister: Unsubscribe];
	/** The lifetime is ending: it runs in this teardown. */
	DuringEnd: [];
	/** The lifetime had ended: it ran at once, and `ran` says how it went. */
	AfterEnd: [ran: Vow<Result<void, Panic<unknown>>>];
}>;

export type { Variants as RegistrationVariants };

/**
 * What `defer` did with a cleanup. A cleanup is never dropped and never
 * fails silently: registered while the lifetime is alive, joined to the
 * teardown while it ends, or run at once once it has ended. Read it with
 * `match`.
 *
 * @example
 * ```ts
 * import { isolate, match } from "@sekhmet/enum/core/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Lifetime } from "@sekhmet/lifetime";
 * import { assert, assertEquals } from "@std/assert";
 *
 * const lifetime = new Lifetime<undefined, string>({
 * 	value: undefined,
 * 	panics: definePanicRuntime(),
 * });
 * const ran: string[] = [];
 *
 * const early = lifetime.defer(() => {
 * 	ran.push("early");
 * });
 * const removed = match(early)({
 * 	Registered: (unregister) => unregister(),
 * 	DuringEnd: () => false,
 * 	AfterEnd: () => false,
 * });
 * lifetime.end("done");
 * const late = lifetime.defer((cause) => {
 * 	ran.push(`late: ${cause}`);
 * });
 *
 * assert(removed);
 * assert(isolate(late, "AfterEnd"));
 * assertEquals(ran, ["late: done"]);
 * ```
 */
export class Registration extends Enum<Variants> {}

/**
 * A cleanup registered on a live lifetime: it runs when the lifetime ends,
 * unless `unregister` removes it first.
 *
 * @param unregister Removes the cleanup; `true` if it was still registered
 * @returns The `Registered` registration
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRegistered, Registered } from "@sekhmet/lifetime/registration/mini";
 *
 * assertEquals(isRegistered(Registered(() => true)), true);
 * ```
 */
export function Registered(unregister: Unsubscribe): Registration {
	return new Registration("Registered", unregister);
}

/**
 * A cleanup joined to a teardown already running: it runs in that teardown.
 *
 * @returns The `DuringEnd` registration
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuringEnd, isDuringEnd } from "@sekhmet/lifetime/registration/mini";
 *
 * assertEquals(isDuringEnd(DuringEnd()), true);
 * ```
 */
export function DuringEnd(): Registration {
	return new Registration("DuringEnd");
}

/**
 * A cleanup given to a lifetime that had ended: it ran at once, and `ran`
 * says how it went.
 *
 * @param ran Settles `Ok` once the cleanup has run, or `Err` of its panic
 * @returns The `AfterEnd` registration
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { resolved } from "@sekhmet/vow/mini";
 * import { AfterEnd, isAfterEnd } from "@sekhmet/lifetime/registration/mini";
 *
 * assertEquals(isAfterEnd(AfterEnd(resolved(Ok(undefined)))), true);
 * ```
 */
export function AfterEnd(ran: Vow<Result<void, Panic<unknown>>>): Registration {
	return new Registration("AfterEnd", ran);
}
