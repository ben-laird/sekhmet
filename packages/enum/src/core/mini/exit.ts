/**
 * Leaving an enum: read its kind ({@linkcode unionKinds}) or value
 * ({@linkcode union}), or handle every variant with {@linkcode match}.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type {
	Enum,
	InferEnum,
	Isolate,
	Kinds,
	SomeVariant,
	Values,
} from "./core.ts";

/**
 * Extracts the value from an enum variant.
 * @param self The enum to extract the value from
 * @returns The value portion of the variant (second element of the tuple)
 */
export function union<T extends SomeVariant>(self: Enum<T>): Values<T> {
	return getStructParams(self).variant[1];
}

/**
 * Extracts the kind from an enum variant.
 * @param self The enum to extract the kind from
 * @returns The kind portion of the variant (first element of the tuple)
 */
export function unionKinds<T extends SomeVariant>(self: Enum<T>): Kinds<T> {
	return getStructParams(self).variant[0];
}

/**
 * Creates a pattern matching function for an enum.
 * Returns a function that takes match arms (handlers for each variant) and executes the appropriate handler.
 * @param self The enum to match against
 * @returns A function that accepts match arms and returns the result of the matched handler
 */
export function match<T extends SomeVariant>(
	self: Enum<T>,
): <U>(arms: MatchArms<T, U>) => U;
/**
 * Creates a pattern matching function for a union of one enum family
 * ({@linkcode OneFamily}) whose members disagree on their type parameters,
 * such as `Result<X, A> | Result<X, B>`. It reads the union as one enum,
 * `Result<X, A | B>`: its arms are read from every member, so the `Err` arm
 * gets `A | B`. A union of enums with different kinds is rejected.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
 *
 * const lookup = (id: number): Result<string, "NotFound"> | Result<string, "Denied"> => {
 *   if (id > 0) return Ok<string, "NotFound">("ada");
 *   return Err<string, "Denied">("Denied");
 * };
 *
 * const said = match(lookup(0))({
 *   Ok: (name) => name,
 *   Err: (error) => `failed: ${error}`, // "NotFound" | "Denied"
 * });
 *
 * assertEquals(said, "failed: Denied");
 * ```
 *
 * @param self The union of enums to match against
 * @returns A function that accepts match arms and returns the result of the matched handler
 */
export function match<S extends Enum<SomeVariant>>(
	self: OneFamily<S>,
): <U>(arms: MatchArms<InferEnum<S>, U>) => U;
export function match<T extends SomeVariant>(
	self: Enum<T>,
): <U>(arms: MatchArms<T, U>) => U {
	return (arms) => arms[unionKinds(self)](...toTupleValueUnsafely(self));
}

/**
 * `S` when it is one enum or a union of one enum family, and `never`
 * otherwise. One family means one set of kinds: every member of the union
 * has the same kinds (`Result<X, A> | Result<X, B>`, `Option<A> |
 * Option<B>`), whatever its type parameters. `Result<X, A> | Option<B>` is
 * two families.
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { OneFamily } from "@sekhmet/enum/core/mini";
 * import type { Option } from "@sekhmet/enum/option/mini";
 * import type { Result } from "@sekhmet/enum/result/mini";
 *
 * type Errors = Result<string, "A"> | Result<string, "B">;
 * assertType<IsExact<OneFamily<Errors>, Errors>>(true);
 *
 * type Mixed = Result<string, "A"> | Option<string>;
 * assertType<IsExact<OneFamily<Mixed>, never>>(true);
 * ```
 *
 * @template S The enum, or union of enums
 * @template Whole The whole union, which `S` distributes over
 */
export type OneFamily<
	S extends Enum<SomeVariant>,
	Whole extends Enum<SomeVariant> = S,
> = [
	S extends S
		? [Kinds<InferEnum<Whole>>] extends [Kinds<InferEnum<S>>]
			? never
			: S
		: never,
] extends [never]
	? Whole
	: never;

/**
 * A record of handler functions for pattern matching, one for each variant kind.
 * Each handler receives the variant's value(s) as arguments and returns a value of type `U`.
 */
export type MatchArms<T extends SomeVariant, U> = {
	[K in Kinds<T>]: (...v: TupleValue<Isolate<T, K>>) => U;
};

function toTupleValueUnsafely<T extends SomeVariant>(
	e: Enum<T>,
): TupleValue<T> {
	const [_, ...v] = getStructParams(e).variant;

	return v as TupleValue<T>;
}

/**
 * Extracts the value portion from an enum variant tuple, excluding the kind.
 * For variants with values `[kind, ...values]`, returns the values as a tuple.
 * For variants without values `[kind]`, returns never.
 */
export type TupleValue<T extends SomeVariant> = T extends [string, ...infer V]
	? V
	: never;
