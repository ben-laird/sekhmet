/**
 * Mini entrypoint for `@sekhmet/lifetime/registration`: the tree-shakable
 * {@linkcode Registration} enum. `defer` hands out the main `Registration`
 * (`@sekhmet/lifetime/registration`, and the package root), generated from
 * this one; it extends this `Registration`, so it works with every mini
 * function too.
 *
 * @example
 * ```ts
 * import { isolate } from "@sekhmet/enum/core/mini";
 * import { Registration } from "@sekhmet/lifetime/registration/mini";
 * import { assert } from "@std/assert";
 *
 * const joined = new Registration("DuringEnd");
 * assert(isolate(joined, "DuringEnd"));
 * ```
 *
 * @module
 */

export {
	Registration,
	type RegistrationVariants,
} from "./registration.ts";
