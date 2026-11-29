/**
 * Tree-shakable `Rejection`: why a machine did not take an event,
 * `Unhandled`, `Refused` or `Stale`, each naming the state that rejected
 * it and the event; for method chaining, import `@sekhmet/machine/rejection`
 * instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import type { Spec } from "@sekhmet/machine";
 * import { isUnhandled, rejectedEvent, Unhandled } from "@sekhmet/machine/rejection/mini";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const rejection = Unhandled<Lamp>({ state: new Enum("Off"), event: new Enum("toggle") });
 *
 * assertEquals(isUnhandled(rejection), true);
 * assertEquals(unionKinds(rejectedEvent(rejection)), "toggle");
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
