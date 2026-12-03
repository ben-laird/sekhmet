/**
 * `invariant`: an assertion function for a condition that holds unless the
 * program is wrong. It narrows like `asserts condition`, and panics when the
 * condition is falsy.
 *
 * @module
 */

import type { Issue } from "@sekhmet/issue/issue/mini/core";
import type { Panic } from "@sekhmet/panic/mini/core";
import {
	type InfoField,
	type InfoFields,
	type InfoShape,
	OPTIONAL_URL,
	STRING,
	UNKNOWN,
} from "../workflow-panic/info-shape.ts";
import { isWorkflowPanic } from "../workflow-panic/workflow-panic.ts";
import type { DefinedAbsent } from "./defined.ts";
import { violated } from "./violation.ts";

/** What {@linkcode invariant} is given besides the condition. */
export interface InvariantOptions {
	/**
	 * What the program should do, phrased as a "should" statement, such as
	 * `"the cart should never be empty at checkout"`
	 */
	readonly expectedBehavior: string;
	/** Where to report the bug, such as the repository's issue tracker */
	readonly issueUrl?: URL;
}

/**
 * Which check broke an invariant, with the value(s) that broke it. `kind`
 * names the check:
 *
 * - `"condition"`: {@linkcode invariant} was given a falsy `condition`.
 * - `"defined"`: `defined` was given an absent `value`, by its `absent`.
 * - `"satisfies"`: `satisfies`'s predicate rejected `value`.
 * - `"equal"`: `invariantEqual` found `actual` unequal to `expected`; each
 *   is present exactly when it could be read off the options.
 */
export type InvariantCheck =
	| {
			readonly kind: "condition";
			/** The falsy condition that broke the invariant */
			readonly condition: unknown;
	  }
	| {
			readonly kind: "defined";
			/** What counted as absent */
			readonly absent: DefinedAbsent;
			/** The absent value */
			readonly value: null | undefined;
	  }
	| {
			readonly kind: "satisfies";
			/** The value the predicate rejected */
			readonly value: unknown;
	  }
	| {
			readonly kind: "equal";
			/** The value the program computed, present when it could be read */
			readonly actual?: unknown;
			/** The value it should have computed, present when it could be read */
			readonly expected?: unknown;
	  };

/**
 * The value of the issue that causes the panic {@linkcode invariant} and the
 * other invariant checks throw. `check` says which check failed and keeps
 * the offending value(s).
 */
export interface InvariantInfo {
	/** Which check failed, with the value(s) that failed it */
	readonly check: InvariantCheck;
	/** What the program should have done */
	readonly expectedBehavior: string;
	/** Where to report the bug, if given */
	readonly issueUrl: URL | undefined;
}

/**
 * Asserts that `condition` is truthy, narrowing it like any `asserts`
 * function, and otherwise panics as `Panic (workflow/Invariant)`. Use it for a
 * condition that is false only when the program has a bug, never to check
 * input (return a `Result` for that).
 *
 * The condition comes first because `asserts` names a parameter; the rest are
 * named options. The message is built around the expected behavior:
 *
 * ```txt
 * an invariant was violated
 * Expected behavior: the cart should never be empty at checkout
 * Please file an issue at https://example.com/issues
 * ```
 *
 * The issue line appears only with an `issueUrl`. The other invariant checks
 * use the same layout, adding a line per offending value.
 *
 * @param condition The condition that must hold
 * @param options The expected behavior, and an optional issue URL
 * @returns Nothing; it panics when `condition` is falsy
 *
 * @example
 * ```ts
 * import { invariant, isInvariantPanic } from "@sekhmet/workflow/invariant";
 * import { assert, assertEquals, assertThrows } from "@std/assert";
 *
 * function checkout(cart: readonly string[]): string {
 *   const first = cart[0];
 *   invariant(first !== undefined, {
 *     expectedBehavior: "the cart should never be empty at checkout",
 *   });
 *   return first; // narrowed to string
 * }
 *
 * assertEquals(checkout(["apple"]), "apple");
 *
 * const thrown = assertThrows(() => checkout([]));
 * assert(isInvariantPanic(thrown));
 * assertEquals(
 *   thrown.message,
 *   "an invariant was violated\n" +
 *     "Expected behavior: the cart should never be empty at checkout",
 * );
 * ```
 */
export function invariant(
	condition: unknown,
	options: InvariantOptions,
): asserts condition {
	if (condition) {
		return;
	}
	violated({ check: { kind: "condition", condition }, options });
}

/**
 * Whether `value` is the panic {@linkcode invariant} (or another invariant
 * check) throws: a `Panic` whose cause is an issue with the code
 * `workflow/Invariant`, from any copy. It accepts the panic of every
 * invariant check (`invariant`, `invariantEqual`, `defined` and
 * `satisfies`); narrow further on the issue value's `check.kind`. It never
 * throws, and passes any `Panic` with such a cause whose value has
 * {@linkcode InvariantInfo}'s fields and types, even one built by hand.
 *
 * It narrows to the mini `Issue`, since another copy's issue has no
 * methods: read it with `Issue.fromMini(payload.cause).value()`.
 *
 * @param value Any caught value
 * @returns True if `value` is an invariant panic, narrowing it to
 *   `Panic<Issue<InvariantInfo>>`
 *
 * @example
 * ```ts
 * import { Issue } from "@sekhmet/issue/issue";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { invariant, isInvariantPanic } from "@sekhmet/workflow/invariant";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * const broken: string[] = [];
 * runtime.setHook(({ payload }) => {
 *   if (isInvariantPanic(payload)) {
 *     broken.push(Issue.fromMini(payload.cause).value().expectedBehavior);
 *   }
 * });
 *
 * runtime.catchUnwind(() => {
 *   invariant(1 > 2, { expectedBehavior: "one should exceed two" });
 * });
 *
 * assertEquals(broken, ["one should exceed two"]);
 * ```
 */
export function isInvariantPanic(
	value: unknown,
): value is Panic<Issue<InvariantInfo>> {
	return isWorkflowPanic({
		value,
		code: "workflow/Invariant",
		info: INVARIANT_INFO_SHAPE,
	});
}

/** What each {@linkcode InvariantCheck} holds besides its `kind`, by kind. */
const CHECK_VARIANTS = {
	condition: { condition: { shape: UNKNOWN } },
	defined: {
		absent: {
			shape: { kind: "literal", values: ["nullish", "undefined", "null"] },
		},
		value: { shape: { kind: "literal", values: [null, undefined] } },
	},
	satisfies: { value: { shape: UNKNOWN } },
	equal: {
		actual: { shape: UNKNOWN, optional: true },
		expected: { shape: UNKNOWN, optional: true },
	},
} as const satisfies Record<InvariantCheck["kind"], InfoFields>;

/** What an {@linkcode InvariantInfo} is, field by field, for the guard. */
const INVARIANT_INFO_SHAPE: InfoShape = {
	kind: "record",
	fields: {
		check: { shape: { kind: "tagged", tag: "kind", variants: CHECK_VARIANTS } },
		expectedBehavior: { shape: STRING },
		issueUrl: { shape: OPTIONAL_URL },
	} satisfies Record<keyof InvariantInfo, InfoField>,
};
