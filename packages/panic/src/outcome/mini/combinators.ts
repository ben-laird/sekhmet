/**
 * Combining outcomes: `and`, `andThen` and the fallible bind `andThenOk`,
 * iteration, `transpose`, and flattening a nested Outcome (`flatten`,
 * `flattenEither`). Each passes a `Panicked` through untouched; `iter`, which
 * returns no Outcome, resumes it.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { type Either, Left, Right } from "@sekhmet/enum/either/mini/core";
import { None, type Option, Some } from "@sekhmet/enum/option/mini/core";
import { Err, type Result } from "@sekhmet/enum/result/mini/core";
import { Ok, type Outcome, Panicked } from "./core.ts";
import { resume } from "./panic.ts";

/**
 * Returns an iterator over the Ok value: it yields the value once. A
 * `Panicked` is resumed when iteration starts: its payload is thrown again.
 *
 * @template T The type of the returned value
 * @template P The type of the panic payload
 * @param self The Outcome to iterate over
 * @returns A generator that yields the Ok value
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, iter } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(Array.from(iter(Ok(42))), [42]);
 * ```
 */
export function* iter<T, P>(
	self: Outcome<T, P>,
): Generator<T, void, undefined> {
	yield resume(self);
}

/**
 * Returns `other` if this Outcome is Ok; a `Panicked` passes through
 * unchanged.
 *
 * @template T The type of the first value
 * @template P The type of the panic payload, shared by both Outcomes
 * @template U The type of the second value
 * @param self The first Outcome
 * @param other The Outcome to return if `self` is Ok
 * @returns `other` if `self` is Ok, otherwise `self`'s Panicked
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, and } from "@sekhmet/panic/outcome/mini";
 *
 * const first: Outcome<number> = Ok(1);
 * const bug: Outcome<number> = Panicked("boom");
 * const second: Outcome<string> = Ok("b");
 *
 * assertEquals(and(first, second), Ok("b"));
 * assertEquals(and(bug, second), Panicked("boom"));
 * ```
 */
export function and<T, P, U>(
	self: Outcome<T, P>,
	other: Outcome<U, P>,
): Outcome<U, P> {
	return andThen(self, () => other);
}

/**
 * Chains work that yields an Outcome onto an Ok value; a `Panicked` passes
 * through unchanged. For fallible work, whose value is a `Result`, chain
 * onto the `Result`'s own value with `andThenOk`.
 *
 * @template T The type of the original value
 * @template P The type of the panic payload
 * @template U The type of the new value
 * @param self The Outcome to chain from
 * @param next A function that takes the Ok value and returns an Outcome
 * @returns The Outcome `next` returns if Ok, otherwise `self`'s Panicked
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, type Outcome, Panicked, andThen } from "@sekhmet/panic/outcome/mini";
 *
 * const half = (n: number): Outcome<number> => {
 *   return n % 2 === 0 ? Ok(n / 2) : Panicked(`odd: ${n}`);
 * };
 * const even: Outcome<number> = Ok(8);
 * const bug: Outcome<number> = Panicked("boom");
 *
 * assertEquals(andThen(even, half), Ok(4));
 * assertEquals(andThen(bug, half), Panicked("boom"));
 * ```
 */
export function andThen<T, P, U>(
	self: Outcome<T, P>,
	next: (value: T) => Outcome<U, P>,
): Outcome<U, P> {
	return match(self)({
		Ok: next,
		Panicked: (payload) => Panicked<U, P>(payload),
	});
}

/**
 * Chains fallible work that crosses a boundary onto fallible work's value:
 * `Ok(Ok(value))` becomes what `next` returns for `value`, and an
 * `Ok(Err(error))` or `Panicked` passes through unchanged. It is the bind of
 * the `Result` inside the Outcome, so two boundary-crossing steps that can
 * each fail chain without a nested match.
 *
 * @template T The type of the original success value
 * @template E The type of the expected error, shared by both steps
 * @template P The type of the panic payload, shared by both steps
 * @template U The type of the new success value
 * @param self An Outcome of a Result
 * @param next A function that takes the success value and returns an Outcome of a Result
 * @returns The Outcome `next` returns if `self` is `Ok(Ok(value))`, otherwise `self`'s Err or Panicked
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err, Ok as ResultOk, type Result, unwrapErr, unwrapOr } from "@sekhmet/enum/result/mini";
 * import { Ok, type Outcome, Panicked, andThenOk, isPanicked, unwrap } from "@sekhmet/panic/outcome/mini";
 *
 * type Step = Outcome<Result<number, string>>;
 *
 * const half = (n: number): Step => {
 *   return Ok(n % 2 === 0 ? ResultOk(n / 2) : Err(`odd: ${n}`));
 * };
 * const even: Step = Ok(ResultOk(8));
 * const failed: Step = Ok(Err("not found"));
 * const bug: Step = Panicked("boom");
 *
 * assertEquals(unwrapOr(unwrap(andThenOk(even, half)), 0), 4);
 * assertEquals(unwrapErr(unwrap(andThenOk(failed, half))), "not found");
 * assertEquals(isPanicked(andThenOk(bug, half)), true);
 * ```
 */
export function andThenOk<T, E, P, U>(
	self: Outcome<Result<T, E>, P>,
	next: (value: T) => Outcome<Result<U, E>, P>,
): Outcome<Result<U, E>, P> {
	return andThen(self, (result) => {
		return match(result)({
			Ok: next,
			Err: (error) => Ok<Result<U, E>, P>(Err<U, E>(error)),
		});
	});
}

/**
 * Transposes an Outcome of an Option into an Option of an Outcome:
 * `Ok(None)` becomes `None`, `Ok(Some(x))` becomes `Some(Ok(x))`, and a
 * `Panicked` becomes `Some` of itself.
 *
 * @template T The type of the value inside the Option
 * @template P The type of the panic payload
 * @param self An Outcome holding an Option
 * @returns An Option holding an Outcome
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { None, Some, isNone, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
 * import { Ok, Panicked, isPanicked, transpose, unwrap } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(unwrap(unwrapOption(transpose(Ok(Some(5))))), 5);
 * assertEquals(isNone(transpose(Ok(None()))), true);
 * assertEquals(isPanicked(unwrapOption(transpose(Panicked("boom")))), true);
 * ```
 */
export function transpose<T, P>(
	self: Outcome<Option<T>, P>,
): Option<Outcome<T, P>> {
	return match(self)({
		Ok: (option) => {
			return match(option)({
				Some: (value) => Some(Ok<T, P>(value)),
				None: () => None<Outcome<T, P>>(),
			});
		},
		Panicked: (payload) => Some(Panicked<T, P>(payload)),
	});
}

/**
 * Flattens an Outcome of an Outcome whose layers share their payload type,
 * following `Result`'s `flatten`: `Ok(inner)` becomes `inner`, and an outer
 * `Panicked` passes through. To keep the layers' panics apart, use
 * `flattenEither`.
 *
 * @template T The type of the inner value
 * @template P The type of the panic payload, shared by both layers
 * @param self An Outcome holding another Outcome
 * @returns The inner Outcome if Ok, otherwise the outer Panicked
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, Panicked, flatten } from "@sekhmet/panic/outcome/mini";
 *
 * assertEquals(flatten(Ok(Ok(6))), Ok(6));
 * assertEquals(flatten(Ok(Panicked("inner"))), Panicked("inner"));
 * assertEquals(flatten(Panicked("outer")), Panicked("outer"));
 * ```
 */
export function flatten<T, P>(self: Outcome<Outcome<T, P>, P>): Outcome<T, P> {
	return andThen(self, (inner) => inner);
}

/**
 * Flattens an Outcome of an Outcome, keeping the two layers' panics apart:
 * the inner layer's payload becomes `Left`, the outer layer's `Right`. Use
 * `flatten` when the layers share their payload type and need no telling
 * apart.
 *
 * @template T The type of the inner value
 * @template P The type of the inner panic payload
 * @template Q The type of the outer panic payload
 * @param self An Outcome holding another Outcome
 * @returns An Outcome whose payload says which layer it came from
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { intoInner, isLeft } from "@sekhmet/enum/either/mini";
 * import { Ok, type Outcome, Panicked, flattenEither, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
 *
 * const inner: Outcome<Outcome<number>> = Ok(Panicked("inner bug"));
 * const outer: Outcome<Outcome<number>> = Panicked("outer bug");
 *
 * assertEquals(isLeft(unwrapPanicked(flattenEither(inner))), true);
 * assertEquals(intoInner(unwrapPanicked(flattenEither(outer))), "outer bug");
 * ```
 */
export function flattenEither<T, P, Q>(
	self: Outcome<Outcome<T, P>, Q>,
): Outcome<T, Either<P, Q>> {
	type Flat = Outcome<T, Either<P, Q>>;

	return match(self)({
		Ok: (inner): Flat => {
			return match(inner)({
				Ok: (value): Flat => Ok(value),
				Panicked: (payload): Flat => Panicked(Left(payload)),
			});
		},
		Panicked: (payload): Flat => Panicked(Right(payload)),
	});
}
