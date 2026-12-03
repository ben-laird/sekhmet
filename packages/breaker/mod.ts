/**
 * `@sekhmet/breaker`: a circuit breaker on `@sekhmet/machine`. A
 * {@linkcode Breaker} stops calling a dependency that keeps failing, waits,
 * then lets one trial through to probe it. Its trip rule, probe rule and
 * clock are parameters, and {@linkcode Breaker.guard} wraps a
 * {@linkcode Recovery}, a typed repair, sync or async, with an open-state
 * policy that answers a turned-away call with a `FailureMode`. `Recovery`
 * and the enums, {@linkcode BreakerState}, {@linkcode BreakerEvent} and
 * {@linkcode GuardError}, are the main forms; each has a tree-shakable
 * `…/mini` path too.
 *
 * @example
 * ```ts
 * import { fail } from "@sekhmet/breaker/recovery";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Breaker, consecutiveFailures, failClosed } from "@sekhmet/breaker";
 * import { assertEquals } from "@std/assert";
 *
 * // The clock's time, which the breaker opens at.
 * const NOW = 1_000;
 *
 * const breaker = new Breaker({
 * 	clock: () => NOW,
 * 	panics: definePanicRuntime(),
 * 	trips: consecutiveFailures(1),
 * });
 * const ping = breaker.guard({ recovery: fail<string, string>("timeout"), whenOpen: failClosed });
 *
 * await ping.run("db").wait();
 *
 * assertEquals(
 * 	breaker.state().unwrapOpen(),
 * 	NOW,
 * 	"one failure should open the breaker at the clock's time",
 * );
 * ```
 *
 * @module
 */

export * from "./src/breaker.ts";
export * from "./src/event/main/mod.ts";
export * from "./src/guard-error/main/mod.ts";
export * from "./src/recovery/main/mod.ts";
export * from "./src/rules.ts";
export * from "./src/spec.ts";
export * from "./src/state/main/mod.ts";
