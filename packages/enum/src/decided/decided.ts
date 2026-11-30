/**
 * The types a main method's signature spells its result with, where its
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

/**
 * What a method accepts for a parameter that {@linkcode Decided} settles: the
 * receiver's type, or the argument's where the receiver leaves it open.
 *
 * It is the same type as `Decided<Self, Arg>`, spelled as a union with the
 * receiver's own, which an argument's type parameter falls back to when
 * nothing else fixes it. After a step that can't fail, one built by
 * `<T, E>(value: T) => Result<T, E>` then can't fail either, rather than
 * failing with `unknown`.
 *
 * @template Self - The receiver's type
 * @template Arg - The argument's type
 *
 * @example
 * ```ts
 * import type { Accepted } from "@sekhmet/enum/decided";
 *
 * const open: Accepted<never, string> = "the argument's";
 * const decided: Accepted<number, string> = 1; // the receiver's
 * ```
 */
export type Accepted<Self, Arg> = Decided<Self, Self> | Decided<Self, Arg>;

/**
 * {@linkcode Decided} for a parameter a value is handed to (`I` in
 * `Effect<I, T, E>`), which a receiver that reads nothing of its input leaves
 * open as `unknown`.
 *
 * With one type argument it is the receiver's type, spelled so that nothing
 * is inferred for `Self` from an argument that must fit it.
 *
 * @template Self - The receiver's type
 * @template Arg - The argument's type
 *
 * @example
 * ```ts
 * import type { DecidedInput } from "@sekhmet/enum/decided";
 *
 * interface Config {
 * 	readonly url: string;
 * }
 *
 * const open: DecidedInput<unknown, Config> = { url: "the argument's" };
 * const decided: DecidedInput<string, Config> = "the receiver's";
 * ```
 */
export type DecidedInput<Self, Arg = Self> =
	// Only unknown has no keys and takes an unknown: any has every key
	[keyof Self, unknown] extends [never, Self] ? Arg : Self;

/**
 * The argument a method takes for a receiver that reads `Self`: `Open` where
 * the receiver leaves its input open (`unknown`), so the argument may decide
 * it, and `Fixed` where it doesn't.
 *
 * The choice wraps the whole argument type, rather than its input alone, so
 * that code generic over the input infers through it.
 *
 * @template Self - The receiver's input
 * @template Open - The argument's type for a receiver that reads nothing
 * @template Fixed - The argument's type for any other receiver
 *
 * @example
 * ```ts
 * import type { WhenInputOpen } from "@sekhmet/enum/decided";
 *
 * const open: WhenInputOpen<unknown, "any step", "a step it can feed"> =
 * 	"any step";
 * const fixed: WhenInputOpen<string, "any step", "a step it can feed"> =
 * 	"a step it can feed";
 * ```
 */
export type WhenInputOpen<Self, Open, Fixed> =
	// As in DecidedInput, only unknown passes
	[keyof Self, unknown] extends [never, Self] ? Open : Fixed;
