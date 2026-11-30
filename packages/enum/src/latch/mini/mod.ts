/**
 * Tree-shakable `Latch`: a two-state value that is `Active(a)` or
 * `Inactive(i)`, immutable. To switch between the two, hold one in a
 * `LatchSlot` (`@sekhmet/enum/latch-slot/mini`). For method chaining, import
 * `@sekhmet/enum/latch` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Inactive, type Latch, isActive, mapOrElse } from "@sekhmet/enum/latch/mini";
 *
 * const connection: Latch<string, string> = Inactive("closed by peer");
 * const status = mapOrElse(connection, (a) => "on " + a, (i) => "off: " + i);
 *
 * assertEquals(isActive(connection), false);
 * assertEquals(status, "off: closed by peer");
 * ```
 *
 * @module
 */

export * from "./combinators.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./transform.ts";
export * from "./unwrap.ts";
