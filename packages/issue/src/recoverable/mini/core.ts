/**
 * The {@linkcode Recoverable} class, where a recovery stands, and its
 * {@linkcode Unhandled} and {@linkcode Handled} constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * Constructs the state of a value not yet handled, holding its value (the
 * `Unhandled` variant).
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param value The typed facts about the problem
 * @returns An `Unhandled` state holding `value`
 */
export function Unhandled<T, R = never>(value: T): Recoverable<T, R> {
	return new Recoverable<T, R>("Unhandled", value);
}

/**
 * Constructs the state of a handled value, holding the residue handling
 * yielded (the `Handled` variant).
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param residue What handling yielded
 * @returns A `Handled` state holding `residue`
 */
export function Handled<T = never, R = unknown>(residue: R): Recoverable<T, R> {
	return new Recoverable<T, R>("Handled", residue);
}

/**
 * The variants of an {@linkcode Recoverable}, for type-level work on them.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 */
type Variants<T, R> = Split<{
	Unhandled: [value: T];
	Handled: [residue: R];
}>;

export type { Variants as RecoverableVariants };

/**
 * Where recovering a value stands: `Unhandled(value)`, what there is to repair,
 * or `Handled(residue)`, what repairing it yielded. It is immutable, and
 * covariant in both type parameters. A `RecoverableSlot` holds one and moves
 * it on.
 *
 * @template T The value there is to repair
 * @template R The residue repairing it yields
 */
export class Recoverable<out T, out R> extends Enum<Variants<T, R>> {}
