/**
 * `unreachable`: a panic for code the type system proves cannot run, such as
 * the default branch of an exhaustive `switch`. Passing the narrowed value
 * makes the exhaustiveness a compile-time check.
 *
 * @module
 */

import type { Issue } from "@sekhmet/issue/issue/mini/core";
import type { Panic } from "@sekhmet/panic/mini/core";
import { describeValue, UNRENDERABLE } from "../workflow-panic/describe.ts";
import {
	type InfoField,
	type InfoShape,
	OPTIONAL_URL,
	UNKNOWN,
} from "../workflow-panic/info-shape.ts";
import { guardedMessage, readField, urlField } from "../workflow-panic/read.ts";
import {
	issueLine,
	isWorkflowPanic,
	messageLines,
	raiseWorkflowPanic,
} from "../workflow-panic/workflow-panic.ts";

/** What {@linkcode unreachable} is given without an impossible value. */
export interface UnreachableOptions {
	/** Where to report the bug, such as the repository's issue tracker */
	readonly issueUrl?: URL;
}

/**
 * What {@linkcode unreachable} is given with the impossible value. `value` is
 * required and typed `never`, so only a value narrowed to `never` compiles,
 * which is what makes a `switch` exhaustive. Being required, it rejects
 * `undefined` and `any` whether or not `exactOptionalPropertyTypes` is on.
 */
export interface UnreachableValueOptions extends UnreachableOptions {
	/** The value that should be impossible here, narrowed to `never` */
	readonly value: never;
}

/**
 * The value of the issue that causes the panic {@linkcode unreachable}
 * throws. `value` is present exactly when the call passed one: the
 * impossible value that arrived anyway.
 */
export interface UnreachableInfo {
	/** The impossible value, when one was passed */
	readonly value?: unknown;
	/** Where to report the bug, if given */
	readonly issueUrl: URL | undefined;
}

/**
 * Panics as `Panic (workflow/Unreachable)`: code the program's types rule out
 * ran anyway. Pass the narrowed value as `value` to make the call compile
 * only when every case is handled; at runtime the value that slipped through
 * (from untyped input, say) is kept in the cause, an issue with the code
 * `workflow/Unreachable` holding an {@linkcode UnreachableInfo}, and
 * rendered in the message without ever throwing, whatever it is:
 *
 * ```txt
 * an unreachable code path was executed
 * Impossible value: { kind: "triangle" }
 * Please file an issue at https://example.com/issues
 * ```
 *
 * The `Impossible value` line appears exactly when the call passed `value`,
 * even if that value is `undefined`, and the issue line only with an
 * `issueUrl`.
 *
 * @param options An issue URL, optional; the overload taking
 *   {@linkcode UnreachableValueOptions} also takes the impossible value
 * @returns Never; it always panics
 *
 * @example
 * ```ts
 * import { Issue } from "@sekhmet/issue/issue";
 * import {
 *   isUnreachablePanic,
 *   unreachable,
 * } from "@sekhmet/workflow/unreachable";
 * import { assert, assertEquals, assertThrows } from "@std/assert";
 *
 * type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number };
 *
 * function area(shape: Shape): number {
 *   switch (shape.kind) {
 *     case "circle":
 *       return Math.PI * shape.r ** 2;
 *     case "square":
 *       return shape.side ** 2;
 *     default:
 *       // Adding a third kind of Shape makes this line a compile error
 *       return unreachable({ value: shape });
 *   }
 * }
 *
 * const fromUntypedInput = JSON.parse('{ "kind": "triangle" }');
 * const thrown = assertThrows(() => area(fromUntypedInput));
 *
 * assert(isUnreachablePanic(thrown));
 * assertEquals(Issue.fromMini(thrown.cause).value().value, { kind: "triangle" });
 * ```
 */
export function unreachable(options?: UnreachableOptions): never;
/**
 * Panics as `Panic (workflow/Unreachable)`, keeping the impossible `value` in
 * the cause issue's value and rendering it in the message. The call compiles
 * only where `value` has been narrowed to `never`.
 *
 * @param options The impossible value, and an optional issue URL
 * @returns Never; it always panics
 */
export function unreachable(options: UnreachableValueOptions): never;
export function unreachable(
	options: UnreachableOptions | UnreachableValueOptions = {},
): never {
	const issueUrl = urlField({ from: options, key: "issueUrl" });
	const read = readField({ from: options, key: "value" });
	if (read.kind === "absent") {
		return raiseWorkflowPanic<UnreachableInfo>({
			code: CODE,
			header: HEADER,
			message: guardedMessage({
				header: HEADER,
				build: () => messageLines([HEADER, issueLine(issueUrl)]),
			}),
			value: { issueUrl },
		});
	}
	const value = read.kind === "present" ? read.value : undefined;
	return raiseWorkflowPanic<UnreachableInfo>({
		code: CODE,
		header: HEADER,
		message: guardedMessage({
			header: HEADER,
			build: () => {
				const shown =
					read.kind === "present" ? describeValue(read.value) : UNRENDERABLE;
				return messageLines([
					HEADER,
					`Impossible value: ${shown}`,
					issueLine(issueUrl),
				]);
			},
		}),
		value: { value, issueUrl },
	});
}

/**
 * Whether `value` is the panic {@linkcode unreachable} throws: a `Panic`
 * whose cause is an issue with the code `workflow/Unreachable`, from any
 * copy. It never throws, and passes any `Panic` with such a cause whose value
 * has {@linkcode UnreachableInfo}'s fields and types, even one built by hand.
 * Read the cause with `Issue.fromMini(payload.cause).value()`.
 *
 * @param value Any caught value
 * @returns True if `value` is an `unreachable` panic, narrowing it to
 *   `Panic<Issue<UnreachableInfo>>`
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import {
 *   isUnreachablePanic,
 *   unreachable,
 * } from "@sekhmet/workflow/unreachable";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * let bugs = 0;
 * runtime.setHook(({ payload }) => {
 *   if (isUnreachablePanic(payload)) bugs++;
 * });
 *
 * runtime.catchUnwind(() => unreachable());
 *
 * assertEquals(bugs, 1);
 * ```
 */
export function isUnreachablePanic(
	value: unknown,
): value is Panic<Issue<UnreachableInfo>> {
	return isWorkflowPanic({ value, code: CODE, info: INFO_SHAPE });
}

const HEADER = "an unreachable code path was executed";

/** The code of the issue an `unreachable` panic carries. */
const CODE = "workflow/Unreachable";

/** What an {@linkcode UnreachableInfo} is, field by field, for the guard. */
const INFO_SHAPE: InfoShape = {
	kind: "record",
	fields: {
		value: { shape: UNKNOWN, optional: true },
		issueUrl: { shape: OPTIONAL_URL },
	} satisfies Record<keyof UnreachableInfo, InfoField>,
};
