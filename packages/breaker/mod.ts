/**
 * `@sekhmet/breaker`: a circuit breaker on `@sekhmet/machine`. A
 * {@linkcode Breaker} stops calling a dependency that keeps failing, waits,
 * then lets one trial through to probe it. Its trip rule, probe rule and
 * clock are parameters, and {@linkcode Breaker.guard} wraps an
 * `@sekhmet/issue` `Recovery`, with an open-state policy that answers a
 * turned-away call with a `FailureMode`. Its enums, {@linkcode BreakerState},
 * {@linkcode BreakerEvent} and {@linkcode GuardError}, are the main forms;
 * each has a tree-shakable `…/mini` path too.
 *
 * @example
 * ```ts
 * import { union } from "@sekhmet/enum/core/mini";
 * import { fail } from "@sekhmet/issue/recovery/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Breaker, consecutiveFailures, failClosed } from "@sekhmet/breaker";
 * import { assert, assertEquals } from "@std/assert";
 *
 * let now = 1_000;
 * const breaker = new Breaker({
 * 	clock: () => now,
 * 	panics: definePanicRuntime(),
 * 	trips: consecutiveFailures(1),
 * });
 * const ping = breaker.guard({ recovery: fail<string, string>("timeout"), whenOpen: failClosed });
 *
 * await ping.run("db").wait();
 * const state = breaker.state();
 * assert(state.isOpen());
 * assertEquals(union(state), 1_000);
 * ```
 *
 * @module
 */

export * from "./src/breaker.ts";
export * from "./src/event/main/mod.ts";
export * from "./src/guard-error/main/mod.ts";
export * from "./src/rules.ts";
export * from "./src/spec.ts";
export * from "./src/state/main/mod.ts";
