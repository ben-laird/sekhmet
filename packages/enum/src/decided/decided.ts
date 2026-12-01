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
 * In code generic over `Self` it stays unsettled, but it accepts a `Self`
 * whatever `Arg` is, and is one where `Arg` is too (a `never` always is).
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
export type Decided<Self, Arg> = [Self, 0] extends [never, 0]
	? [Self] extends [unknown]
		? // `Self | Arg`, so a generic `Self` fits; the index and the arm below
			// steer inference (docs/decisions/enum.md, decision 5).
			{ either: Self | Arg }[[Self] extends [unknown] ? "either" : never]
		: Arg
	: Self;
// {}

/**
 * {@linkcode Decided} for a step, as a main method's argument spells it. It is
 * the same type, under another identity: TypeScript takes one deferred
 * conditional type for another of the same root, and a value's own type must
 * not be taken for a step's.
 *
 * @template Self - The receiver's type
 * @template Arg - The argument's type
 *
 * @example
 * ```ts
 * import type { Taken } from "@sekhmet/enum/decided";
 *
 * const open: Taken<never, string> = "the argument's";
 * const decided: Taken<number, string> = 1; // the receiver's
 * ```
 */
export type Taken<Self, Arg> = [Self, 1] extends [never, 1]
	? [Self] extends [unknown]
		? { either: Self | Arg }[[Self] extends [unknown] ? "either" : never]
		: Arg
	: Self;
// {}

/**
 * What a probe of a receiver falls back to when the receiver doesn't leave the
 * parameter open. No value has this type.
 *
 * @example
 * ```ts
 * import type { Merge, Settled } from "@sekhmet/enum/decided";
 *
 * const decided: Merge<Settled, number, string> = 1; // the receiver's
 * ```
 */
export interface Settled {
	/** Only names the type. */
	readonly "~settled": true;
}

/**
 * Any value, as a union: where a main method's probe hands a callback one,
 * a receiver's type fits it, and `unknown` would absorb the probe's own.
 *
 * @example
 * ```ts
 * import type { Anything } from "@sekhmet/enum/decided";
 *
 * const values: Anything[] = [1, "a", {}, null, undefined];
 * ```
 */
export type Anything =
	| NonNullable<unknown>
	| null
	| undefined
	// biome-ignore lint/suspicious/noConfusingVoidType: a callback may be handed void
	| void;
// {}

/**
 * The type a main method's result settles on for a parameter: the receiver's
 * where a probe found it {@linkcode Settled}, in generic code too, and what
 * {@linkcode Decided} gives where the probe found it open.
 *
 * @template Probe - What the probe of the receiver found
 * @template Self - The receiver's type
 * @template Arg - The argument's type
 *
 * @example
 * ```ts
 * import type { Merge, Settled } from "@sekhmet/enum/decided";
 *
 * const open: Merge<never, never, string> = "the argument's";
 * const decided: Merge<Settled, number, string> = 1; // the receiver's
 * ```
 */
export type Merge<Probe, Self, Arg> = Settled extends Probe
	? Self
	: Decided<Self, Arg>;
// {}
