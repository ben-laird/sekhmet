/**
 * The {@linkcode IssueState} class, where an issue stands, and its
 * {@linkcode Unhandled} and {@linkcode Handled} constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * Constructs the state of an issue not yet handled, holding its value (the
 * `Unhandled` variant).
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param value The typed facts about the problem
 * @returns An `Unhandled` state holding `value`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union, unionKinds } from "@sekhmet/enum/core/mini";
 * import { type IssueState, Unhandled } from "@sekhmet/issue/state/mini";
 *
 * const pending: IssueState<string, number> = Unhandled("app.json");
 *
 * assertEquals([unionKinds(pending), union(pending)], ["Unhandled", "app.json"]);
 * ```
 */
export function Unhandled<T, R>(value: T): IssueState<T, R> {
	return new IssueState<T, R>("Unhandled", value);
}

/**
 * Constructs the state of a handled issue, holding the residue handling
 * yielded (the `Handled` variant).
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 * @param residue What handling yielded
 * @returns A `Handled` state holding `residue`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { union, unionKinds } from "@sekhmet/enum/core/mini";
 * import { Handled, type IssueState } from "@sekhmet/issue/state/mini";
 *
 * const done: IssueState<string, number> = Handled(8080);
 *
 * assertEquals([unionKinds(done), union(done)], ["Handled", 8080]);
 * ```
 */
export function Handled<T, R>(residue: R): IssueState<T, R> {
	return new IssueState<T, R>("Handled", residue);
}

/**
 * The variants of an {@linkcode IssueState}, for type-level work on them.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 */
type Variants<T, R> = Split<{
	Unhandled: [value: T];
	Handled: [residue: R];
}>;

export type { Variants as IssueStateVariants };

/**
 * Where an issue stands: `Unhandled(value)`, holding the typed facts about
 * the problem, or `Handled(residue)`, holding what handling yielded. Read it
 * from an issue with `state`, build one with {@linkcode Unhandled} or
 * {@linkcode Handled}, and test it with enum's `match` or this feature's
 * predicates.
 *
 * A state is an immutable snapshot: handling never changes one, it gives
 * the issue a new state. Its issue switches states in place, so it is
 * invariant in both type parameters (see #98): a widened view can't write
 * the wrong residue.
 *
 * @template T The typed facts about the problem
 * @template R The residue handling yields
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { issue, state } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue<{ readonly path: string }, number>({
 * 	value: { path: "app.json" },
 * 	code: "config/NotFound",
 * 	message: "No config file at `app.json`.",
 * });
 * const line = match(state(notFound))({
 * 	Unhandled: ({ path }) => `missing ${path}`,
 * 	Handled: (port) => `using port ${port}`,
 * });
 *
 * assertEquals(line, "missing app.json");
 * ```
 */
export class IssueState<in out T, in out R> extends Enum<Variants<T, R>> {}
