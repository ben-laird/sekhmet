/**
 * The {@linkcode Recovery} class, the `succeed`, `fail` and `sync`
 * constructors, and `run`.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { type Outcome, Ok as Returned } from "@sekhmet/panic/outcome/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { resolved, type Vow } from "@sekhmet/vow/mini";

/**
 * A typed repair: `(value: T) => Vow<Outcome<Result<R, E>>>`. Given a
 * value, it yields `Ok(Ok(residue))` with the residue that gets past the
 * problem, `Ok(Err(error))` with the error it failed with, or
 * `Panicked(payload)` with the payload of a bug it hit. The `Outcome` says
 * whether the repair returned without panicking, and the `Result` inside
 * says whether it succeeded. `fromPromise` makes one for a `Panic` its
 * promise rejects with, and the panic runtime's hook reports it; a
 * hand-built `Panicked` (from `new Recovery`) is not reported. Every
 * combinator stops at it. A recovery can be sync or async; a sync one
 * returns an already-resolved vow.
 *
 * A throw from a callback (a repair, or a step, builder, test or mapping a
 * combinator runs) is a bug, and nothing turns it into an outcome. Where it
 * lands depends on whether the chain is still sync when the callback runs.
 * In a sync chain, it propagates to whoever ran the recovery. Once an async
 * recovery has run before it (say a `sync` repair that `or` runs after a
 * `fromPromise` one fails), the callback runs inside a vow dependent: the
 * throw reaches the panic hook of `fromPromise`'s boundary, once (a `Panic`
 * as it is, anything else as the `cause` of one), and that run never
 * settles (a derived vow has no state for a throw in place of a value;
 * tracked in #127).
 *
 * Its type decides which values it fits (its value type `T` and residue
 * type `R`), so it never needs to decline at runtime. Build one with
 * `new Recovery(fn)`, or with {@linkcode succeed}, {@linkcode fail},
 * {@linkcode sync} or `fromPromise`.
 *
 * @template T The value it repairs
 * @template R The residue it yields
 * @template E The error it fails with
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import { Ok as Returned, unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { Recovery, run } from "@sekhmet/breaker/recovery/mini";
 * import { resolved, wait } from "@sekhmet/vow/mini";
 *
 * const byName = new Recovery(({ path }: { readonly path: string }) => {
 * 	return resolved(Returned(Ok<number, never>(path === "dev.json" ? 3000 : 80)));
 * });
 *
 * assertEquals(unwrap(unwrapOutcome(await wait(run(byName, { path: "dev.json" })))), 3000);
 * ```
 */
export class Recovery<T, out R, out E> extends Struct<
	(value: T) => Vow<Outcome<Result<R, E>>>
> {}

/**
 * Runs a recovery on a value.
 *
 * @template T The value it repairs
 * @template R The residue it yields
 * @template E The error it fails with
 * @param self The recovery to run
 * @param value The value to repair
 * @returns A vow of `Ok` with the residue as `Ok` or the error as `Err`, or
 *   of a panic as `Panicked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/result/mini";
 * import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { run, succeed } from "@sekhmet/breaker/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * assertEquals(unwrap(unwrapOutcome(await wait(run(succeed(8080), "ignored")))), 8080);
 * ```
 */
export function run<T, R, E>(
	self: Recovery<T, R, E>,
	value: T,
): Vow<Outcome<Result<R, E>>> {
	return getStructParams(self)(value);
}

/**
 * A recovery that always succeeds with `residue`, whatever the value.
 *
 * @template T The value it repairs
 * @template R The residue it yields
 * @param residue The residue it yields
 * @returns A recovery that resolves `Ok(Ok(residue))` at once
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/result/mini";
 * import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { run, succeed } from "@sekhmet/breaker/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const useDefault = succeed({ port: 8080 });
 *
 * assertEquals(unwrap(unwrapOutcome(await wait(run(useDefault, "app.json")))), { port: 8080 });
 * ```
 */
export function succeed<T, R>(residue: R): Recovery<T, R, never> {
	return new Recovery<T, R, never>(() => {
		return resolved(Returned(Ok<R, never>(residue)));
	});
}

/**
 * A recovery that always fails with `error`, whatever the value.
 *
 * @template T The value it repairs
 * @template E The error it fails with
 * @param error The error it fails with
 * @returns A recovery that resolves `Ok(Err(error))` at once
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapErr } from "@sekhmet/enum/result/mini";
 * import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { fail, run } from "@sekhmet/breaker/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * assertEquals(unwrapErr(unwrapOutcome(await wait(run(fail("read-only"), "app.json")))), "read-only");
 * ```
 */
export function fail<T, E>(error: E): Recovery<T, never, E> {
	return new Recovery<T, never, E>(() => {
		return resolved(Returned(Err<never, E>(error)));
	});
}

/**
 * A recovery from a synchronous repair: its `Result` is the `Ok` outcome of
 * an already-resolved vow. A throw from `repair` is a bug, and follows
 * {@linkcode Recovery}'s rule for throws: it propagates in a sync chain, and
 * reaches the panic hook in an async one, where the run never settles.
 *
 * @template T The value it repairs
 * @template R The residue it yields
 * @template E The error it fails with
 * @param repair Turns the value into the residue, or the error
 * @returns A recovery that resolves at once with `repair`'s result
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err, Ok, unwrap } from "@sekhmet/enum/result/mini";
 * import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { run, sync } from "@sekhmet/breaker/recovery/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const parsePort = sync((text: string) => {
 * 	const port = Number(text);
 * 	return Number.isInteger(port) ? Ok(port) : Err(`not a port: ${text}`);
 * });
 *
 * assertEquals(unwrap(unwrapOutcome(await wait(run(parsePort, "8080")))), 8080);
 * ```
 */
export function sync<T, R, E>(
	repair: (value: T) => Result<R, E>,
): Recovery<T, R, E> {
	return new Recovery<T, R, E>((value) => {
		return resolved(Returned<Result<R, E>>(repair(value)));
	});
}
