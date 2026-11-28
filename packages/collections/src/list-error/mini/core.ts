/**
 * The {@linkcode ListError} class, what each of its variants holds
 * ({@linkcode OutOfBoundsWrite}, {@linkcode FullWrite}), and its
 * `OutOfBounds` and `Full` constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/** A write to an index the list doesn't have, with the value handed back. */
export interface OutOfBoundsWrite<T> {
	/** The index written to */
	readonly index: number;
	/** The list's length at the time: valid indices are `0` to `len - 1` */
	readonly len: number;
	/** The value that was not written, handed back */
	readonly value: T;
}

/** A push onto a list at its maximum length, with the value handed back. */
export interface FullWrite<T> {
	/** The list's length, which is the maximum, `2 ** 32 - 1` */
	readonly len: number;
	/** The value that was not pushed, handed back */
	readonly value: T;
}

/**
 * The variants of a {@linkcode ListError}, for type-level work on them.
 *
 * @template T The type of the value handed back
 */
type Variants<T> = Split<{
	/** The index is not in the list. */
	OutOfBounds: [outOfBounds: OutOfBoundsWrite<T>];
	/** The list is at its maximum length. */
	Full: [full: FullWrite<T>];
}>;

export type { Variants as ListErrorVariants };

/**
 * Why a list did not take a value: `OutOfBounds` when `set` was given an
 * index the list doesn't have, and `Full` when `push` met a list at the
 * maximum array length. Either way the list is unchanged, and the error
 * hands the value back, so a failed write never loses it.
 *
 * An error is a plain value, so it is covariant in the value's type.
 *
 * @template T The type of the value handed back
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * const error = OutOfBounds({ index: 5, len: 2, value: "late" });
 * const said = match(error)({
 * 	OutOfBounds: ({ index, len }) => `no index ${index} in a list of ${len}`,
 * 	Full: () => "full",
 * });
 *
 * assertEquals(said, "no index 5 in a list of 2");
 * ```
 */
export class ListError<out T> extends Enum<Variants<T>> {}

/**
 * The error of a write to an index the list doesn't have.
 *
 * @template T The type of the value handed back
 * @param outOfBounds The index, the list's length, and the value
 * @returns The `OutOfBounds` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOutOfBounds, OutOfBounds } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(isOutOfBounds(OutOfBounds({ index: 3, len: 0, value: 1 })), true);
 * ```
 */
export function OutOfBounds<T>(outOfBounds: OutOfBoundsWrite<T>): ListError<T> {
	return new ListError<T>("OutOfBounds", outOfBounds);
}

/**
 * The error of a push onto a list at the maximum array length.
 *
 * @template T The type of the value handed back
 * @param full The list's length and the value
 * @returns The `Full` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Full, isFull } from "@sekhmet/collections/list-error/mini";
 *
 * assertEquals(isFull(Full({ len: 2 ** 32 - 1, value: 1 })), true);
 * ```
 */
export function Full<T>(full: FullWrite<T>): ListError<T> {
	return new ListError<T>("Full", full);
}
