/**
 * The panic channel, the only functions that see a `Panicked`: `mapPanicked`,
 * `inspectPanicked`, `panicked`, `expectPanicked`, `unwrapPanicked`, `recover`
 * and `resume`.
 *
 * @module
 */

import { match, union } from "@sekhmet/enum/core/mini/exit";
import {
	assertIsolated,
	inspectIsolated,
} from "@sekhmet/enum/core/mini/isolate";
import { None, type Option, Some } from "@sekhmet/enum/option/mini/core";
import { Ok, type Outcome, Panicked } from "./core.ts";

/**
 * Maps an Outcome's panic payload by applying a function to it. An `Ok`
 * passes through unchanged.
 *
 * @template T The type of the returned value
 * @template P The type of the original panic payload
 * @template Q The type of the mapped panic payload
 * @param self The Outcome to map
 * @param mapping A function that transforms the payload
 * @returns The Outcome with its payload mapped if Panicked, otherwise unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, mapPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * const describe = (payload: unknown): string => String(payload);
 * const bug: Outcome<number> = Panicked(404);
 *
 * assertEquals(mapPanicked(bug, describe), Panicked("404"));
 * assertEquals(mapPanicked(Ok(1), describe), Ok(1));
 * ```
 */
export function mapPanicked<T, P, Q>(
	self: Outcome<T, P>,
	mapping: (payload: P) => Q,
): Outcome<T, Q> {
	return match(self)({
		Ok: (value) => Ok<T, Q>(value),
		Panicked: (payload) => Panicked<T, Q>(mapping(payload)),
	});
}

/**
 * Calls a function with the panic payload, if Panicked, and returns the
 * Outcome itself, so calls chain. Use it to log a panic without handling it.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to inspect
 * @param inspector A function that receives the payload
 * @returns `self`, unchanged
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, inspectPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * const seen: unknown[] = [];
 * const bug: Outcome<number> = Panicked("boom");
 *
 * assertEquals(inspectPanicked(bug, (p) => seen.push(p)), bug);
 * inspectPanicked(Ok(1), (p) => seen.push(p)); // does nothing
 * assertEquals(seen, ["boom"]);
 * ```
 */
export function inspectPanicked<T, P>(
	self: Outcome<T, P>,
	inspector: (payload: P) => void,
): Outcome<T, P> {
	inspectIsolated(self, "Panicked", inspector);

	return self;
}

/**
 * Converts an Outcome to an Option of its panic payload: `Panicked(p)`
 * becomes `Some(p)`, and `Ok` becomes `None`.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to convert
 * @returns Some holding the payload if Panicked, otherwise None
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { Ok, Panicked, panicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrap(panicked(Panicked("boom"))), "boom");
 * assertEquals(isNone(panicked(Ok(1))), true);
 * ```
 */
export function panicked<T, P>(self: Outcome<T, P>): Option<P> {
	return match(self)({
		Ok: () => None<P>(),
		Panicked: (payload) => Some(payload),
	});
}

/**
 * Returns the panic payload, or throws with a custom message if the Outcome
 * is Ok.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to unwrap
 * @param message The message to throw if the Outcome is Ok
 * @returns The panic payload
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with the provided message and an `enum/UnexpectedVariant` issue as its cause, if the Outcome is Ok
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok, Panicked, expectPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(expectPanicked(Panicked("boom"), "should have thrown"), "boom");
 * assertThrows(() => expectPanicked(Ok(1), "should have thrown"), Panic, "should have thrown");
 * ```
 */
export function expectPanicked<T, P>(self: Outcome<T, P>, message: string): P {
	assertIsolated(self, "Panicked", message);

	return union(self);
}

/**
 * Returns the panic payload, or throws if the Outcome is Ok.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to unwrap
 * @returns The panic payload
 * @throws {Panic} `Panic (enum/UnexpectedVariant)`, with an `enum/UnexpectedVariant` issue as its cause, if the Outcome is Ok
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/panic";
 * import { Ok, Panicked, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrapPanicked(Panicked("boom")), "boom");
 * assertThrows(() => unwrapPanicked(Ok(1)), Panic, "Outcome unwrap failed!");
 * ```
 */
export function unwrapPanicked<T, P>(self: Outcome<T, P>): P {
	return expectPanicked(self, "Outcome unwrap failed!");
}

/**
 * Recovers from a panic, the way a `catch_unwind` caller does: returns the
 * Ok value, or, for a `Panicked`, what `handler` returns for its payload.
 * It is the one fallback for a panic; every other function resumes one.
 *
 * For fallible work, `T` is a `Result`, so the handler returns one too. To
 * keep a returned error apart from one the handler makes, map the inner
 * `Result`'s error to `Left` first and have the handler return `Right`.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to recover
 * @param handler A function that turns the payload into a value
 * @returns The Ok value, or the handler's value for a panic
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err, Ok as ResultOk, type Result } from "@sekhmet/enum/result/mini";
 * import { Ok, type Outcome, Panicked, recover } from "@sekhmet/panic/outcome/mini";
 *
 * const toError = (payload: unknown): Result<number, string> => {
 *   return Err(`bug: ${String(payload)}`);
 * };
 * const bug: Outcome<Result<number, string>> = Panicked("boom");
 * const returned: Outcome<Result<number, string>> = Ok(ResultOk(1));
 *
 * assertEquals(recover(bug, toError), Err("bug: boom"));
 * assertEquals(recover(returned, toError), ResultOk(1));
 * ```
 */
export function recover<T, P>(
	self: Outcome<T, P>,
	handler: (payload: P) => T,
): T {
	return match(self)({
		Ok: (value) => value,
		Panicked: handler,
	});
}

/**
 * Resumes a panic, like Rust's `resume_unwind`: if the Outcome is Panicked,
 * it throws the payload again, unchanged. Otherwise it returns the Ok value,
 * now that no panic is left in it.
 *
 * The payload is thrown as is, and how an outer boundary reports it is the
 * runtime's rule. A boundary's payload is a `Panic`, recorded by the runtime
 * that caught it, so an outer boundary of that runtime does not report it
 * again; another runtime's boundary reports it once. A payload of your own
 * that is no `Panic` is wrapped in one by the boundary that catches it.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to resume
 * @returns The Ok value
 * @throws The panic payload, unchanged, if the Outcome is Panicked
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Ok, Panicked, resume } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(resume(Ok(1)), 1);
 * assertThrows(() => resume(Panicked(new RangeError("too big"))), RangeError, "too big");
 * ```
 */
export function resume<T, P>(self: Outcome<T, P>): T {
	return match(self)({
		Ok: (value) => value,
		Panicked: (payload): never => {
			throw payload;
		},
	});
}
