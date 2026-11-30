/**
 * The {@linkcode Memo} class and its `Unset`, `Value` and `Poisoned`
 * constructors. Private to the package: `once` keeps its state in one.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/** The variants of a {@linkcode Memo}, for type-level work on them. */
type Variants<T> = Split<{
	/** The computation hasn't run yet. */
	Unset: [];
	/** The computation ran and returned `value`. */
	Value: [value: T];
	/** The computation threw `payload`, poisoning the memo. */
	Poisoned: [payload: unknown];
}>;

export type { Variants as MemoVariants };

/**
 * Where a memo stands: `Unset()` before its computation runs, `Value(value)`
 * once it returned, or `Poisoned(payload)` once it threw. An enum, so the
 * poisoned case is explicit.
 */
export class Memo<out T> extends Enum<Variants<T>> {}

/**
 * A memo whose computation hasn't run yet.
 *
 * @returns The `Unset` memo
 */
export function Unset<T = never>(): Memo<T> {
	return new Memo<T>("Unset");
}

/**
 * A memo whose computation returned `value`.
 *
 * @param value What the computation returned
 * @returns The `Value` memo
 */
export function Value<T>(value: T): Memo<T> {
	return new Memo<T>("Value", value);
}

/**
 * A memo whose computation threw `payload`.
 *
 * @param payload What the computation threw
 * @returns The `Poisoned` memo
 */
export function Poisoned<T = never>(payload: unknown): Memo<T> {
	return new Memo<T>("Poisoned", payload);
}
