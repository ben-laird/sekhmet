/**
 * The {@linkcode Vow} class and its {@linkcode Resolver} type.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini/core";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { getStructParams } from "@sekhmet/primordials/struct";

/**
 * A resolver function that accepts a value to resolve a Vow.
 *
 * @template T The type of value being resolved
 */
export type Resolver<T> = (arg: T) => void;

/**
 * Registers a dependent on a pending Vow: the dependent runs once, with the
 * value, when the vow resolves.
 *
 * Calling it after the vow has resolved runs the dependent at once.
 *
 * @template T The type of value the vow resolves with
 */
export type Subscribe<T> = (dependent: (value: T) => void) => void;

/**
 * The variant types for a Vow.
 *
 * Represents the two possible states:
 * - `Pending`: Waiting for resolution, with a {@linkcode Subscribe} function
 *   that registers a dependent
 * - `Resolved`: Contains the resolved value
 *
 * `Pending` holds only a way to subscribe, never the dependents themselves,
 * so `T` appears only in output positions and a Vow is covariant in `T`.
 */
type Variants<T> = Split<{
	Pending: [subscribe: Subscribe<T>];
	Resolved: [value: T];
}>;

export type { Variants as VowVariants };

/**
 * Where a vow's resolution stands, inside its constructor's closure:
 * `Resolving` while its dependents are being drained.
 */
type Phase<T> =
	| { readonly kind: "Pending" }
	| { readonly kind: "Resolving" }
	| { readonly kind: "Settled"; readonly value: T };

/**
 * A synchronous promise-like abstraction built on the Enum framework.
 *
 * Vow is similar to Promise but operates synchronously. When resolved,
 * it immediately notifies all dependents. This is useful for building
 * synchronous data flow patterns where you want promise-like semantics
 * without async/await.
 *
 * @template T The type of the resolved value
 *
 * @example
 * ```ts
 * import { map, Vow, vowWithResolver, wait } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * // Create a vow that resolves immediately
 * const vow = new Vow<number>((resolve) => {
 *   resolve(42);
 * });
 *
 * // Chain transformations
 * const doubled = map(vow, (n) => n * 2);
 * assertEquals(await wait(doubled), 84);
 *
 * // Create a deferred vow
 * const { vow: deferred, resolve } = vowWithResolver<string>();
 * const greeting = map(deferred, (s) => `Resolved: ${s}`);
 * resolve("hello");
 * assertEquals(await wait(greeting), "Resolved: hello");
 * ```
 */
export class Vow<out T> extends Enum<Variants<T>> {
	/**
	 * Creates a new Vow with an executor function.
	 *
	 * The executor receives a resolve function that can be called to resolve
	 * the vow. If resolve is called synchronously within the executor, the
	 * vow will be resolved immediately.
	 *
	 * Resolving runs every dependent once, in registration order. A
	 * dependent subscribed while the vow is resolving joins the end of that
	 * queue; one subscribed after resolution finishes runs at once. If any
	 * dependents throw, the rest still run and the vow is still resolved; then
	 * `resolve` throws to its caller. One throw is rethrown unchanged, so its
	 * identity survives (a panic boundary recognizes a payload it already
	 * reported). Two or more are thrown as one `Panic (vow/DependentsThrew)`
	 * whose cause is an issue (code `vow/DependentsThrew`) with the value
	 * `{ thrown }`, every throw in the order the dependents ran. A vow derived
	 * with `map` and the like follows the same rule, so a single throw
	 * anywhere in a chain surfaces unchanged at the top. Only the first call
	 * to `resolve` has any effect.
	 *
	 * @param executor Function that receives the resolve callback
	 * @throws When the executor resolves at once and dependents throw: a
	 *   single throw unchanged, or a `Panic (vow/DependentsThrew)` for several
	 */
	constructor(executor: (resolve: Resolver<T>) => void) {
		const dependents: ((value: T) => void)[] = [];
		let phase: Phase<T> = { kind: "Pending" };

		super("Pending", (dependent) => {
			if (phase.kind !== "Settled") {
				dependents.push(dependent);
				return;
			}

			dependent(phase.value);
		});

		executor((value) => {
			if (phase.kind !== "Pending") {
				return;
			}

			phase = { kind: "Resolving" };
			getStructParams(this).variant = ["Resolved", value];

			const thrown: unknown[] = [];

			// The array iterator is live, so dependents subscribed meanwhile run too
			for (const dependent of dependents) {
				try {
					dependent(value);
				} catch (cause: unknown) {
					thrown.push(cause);
				}
			}

			dependents.length = 0;
			phase = { kind: "Settled", value };

			// One throw keeps its identity, so a boundary still recognizes it
			const [single, ...rest] = thrown;
			if (thrown.length === 1) throw single;
			if (rest.length > 0) raiseDependentsThrew(thrown);
		});
	}
}

/**
 * The facts of a `vow/DependentsThrew` issue, the cause of the panic a vow's
 * `resolve` throws when two or more of its dependents threw.
 *
 * @example
 * ```ts
 * import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
 * import { readIssue } from "@sekhmet/issue/issue";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { type DependentsThrewInfo, map, vowWithResolver } from "@sekhmet/vow/mini";
 *
 * const { vow, resolve } = vowWithResolver<number>();
 * const [first, second] = [new Error("first"), new Error("second")];
 * map(vow, () => {
 * 	throw first;
 * });
 * map(vow, () => {
 * 	throw second;
 * });
 *
 * const thrown = assertThrows(() => resolve(1));
 * assertInstanceOf(thrown, Panic);
 *
 * const info: DependentsThrewInfo = { thrown: [first, second] };
 * assertEquals(readIssue(thrown.cause)?.value(), info);
 * ```
 */
export interface DependentsThrewInfo {
	/** Every throw, unchanged, in the order the dependents ran */
	readonly thrown: readonly unknown[];
}

/**
 * Panics with every throw of one `resolve`, in the order the dependents ran,
 * as the value of a `vow/DependentsThrew` issue. Only the count goes in the
 * panic's message, so building it never reads a thrown value.
 */
function raiseDependentsThrew(thrown: readonly unknown[]): never {
	const info: DependentsThrewInfo = { thrown };
	return raiseToPanic(
		issue({
			code: "vow/DependentsThrew",
			message: "Several dependents threw while a vow resolved.",
			value: info,
		}),
		{ message: `${thrown.length} dependents threw while a vow resolved.` },
	);
}
