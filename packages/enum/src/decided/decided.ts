/**
 * The type a main method's signature spells its result with, where its
 * receiver and its argument each have a type for one parameter.
 *
 * @module
 */

/**
 * The type a receiver and an argument settle on for a parameter a value is
 * read from (`E` in `Result<T, E>`): the receiver's, or the argument's where
 * the receiver leaves it open (`never`), as an `Ok` does its error.
 *
 * It is never a union of the two, and an argument that doesn't fit the
 * receiver's type is an error at the call.
 *
 * @template Self - The receiver's type
 * @template Arg - The argument's type
 *
 * @example
 * ```ts
 * import type { Decided } from "@sekhmet/enum/decided";
 *
 * const open: Decided<never, string> = "the argument's";
 * const decided: Decided<number, string> = 1; // the receiver's
 * ```
 */
export type Decided<Self, Arg> = [Self] extends [never] ? Arg : Self;
