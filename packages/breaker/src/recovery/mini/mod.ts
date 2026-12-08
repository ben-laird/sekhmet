/**
 * Tree-shakable `Recovery`: a typed repair, `(value: T) =>
 * Vow<Outcome<Result<R, E>>>`, that gets past a problem by yielding a
 * residue. Every operation is a
 * free function taking the recovery first; for method chaining, import
 * `@sekhmet/breaker/recovery` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Ok as Returned } from "@sekhmet/panic/outcome/mini";
 * import { fail, map, or, run, succeed } from "@sekhmet/breaker/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const readBackup = fail<string, string>("`app.bak` can't be read.");
 * const useDefault = map(succeed<string, number>(8080), (port) => ({ port }));
 * const recovery = or(readBackup, useDefault);
 *
 * assertEquals(await wait(run(recovery, "app.json")), Returned(Ok({ port: 8080 })));
 * ```
 *
 * @module
 */

export * from "./combinators.ts";
export * from "./core.ts";
export * from "./promise.ts";
export * from "./transform.ts";
