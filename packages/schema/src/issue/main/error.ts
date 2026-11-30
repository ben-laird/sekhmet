/**
 * A schema's error with its issues as main: {@linkcode MainError} spells it,
 * and {@linkcode toMainError} converts one deeply. The main `Schema`'s
 * `parse` and `parseSync` hand out their errors through it, so a main user
 * reads every `SchemaIssue`, however deep in `Issues`, with its methods.
 *
 * Hand-written: gen-main's `errors` option names it for the core main.
 *
 * @module
 */

import { union } from "@sekhmet/enum/core/mini";
import {
	entries,
	Issues,
	isIssues,
	type Located,
} from "@/src/core/mini/issues.ts";
import type { SchemaIssue as MiniSchemaIssue } from "@/src/issue/mini/core.ts";
import { isInvalidUnion, isSchemaIssue } from "@/src/issue/mini/predicates.ts";
import { InvalidUnion, SchemaIssue } from "./mod.ts";

/**
 * A schema's error `E` with every `SchemaIssue` in it spelled as the main
 * class: a `SchemaIssue` itself, or `Issues` of them, at any depth. Any
 * other error is unchanged.
 *
 * @template E The schema's error
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { Issues } from "@sekhmet/schema/core";
 * import type { SchemaIssue as MiniSchemaIssue } from "@sekhmet/schema/issue/mini";
 * import type { SchemaIssue } from "@sekhmet/schema/issue";
 * import type { MainError } from "@sekhmet/schema/issue/error";
 *
 * assertType<IsExact<MainError<Issues<MiniSchemaIssue>>, Issues<SchemaIssue>>>(true);
 * assertType<IsExact<MainError<"odd">, "odd">>(true);
 * ```
 */
export type MainError<E> = E extends MiniSchemaIssue
	? SchemaIssue
	: E extends Issues<infer F>
		? Issues<MainError<F>>
		: E;

/**
 * Converts a schema's error deeply: every mini `SchemaIssue` in it, in
 * `Issues` and in an `InvalidUnion`'s branches too, becomes the main one.
 * Any other value is returned as it is.
 *
 * @template E The schema's error
 * @param error The error to convert
 * @returns The error, with main issues
 *
 * @example
 * ```ts
 * import { assertEquals, assertInstanceOf } from "@std/assert";
 * import { entries, fromError } from "@sekhmet/schema/core/mini";
 * import { Custom } from "@sekhmet/schema/issue/mini";
 * import { SchemaIssue } from "@sekhmet/schema/issue";
 * import { toMainError } from "@sekhmet/schema/issue/error";
 *
 * const [entry] = entries(toMainError(fromError(Custom({ input: 1, message: "no" }))));
 *
 * assertInstanceOf(entry.error, SchemaIssue, "the issue should be the main class");
 * assertEquals(entry.error.isCustom(), true, "it should read with its methods");
 * ```
 */
export function toMainError<E>(error: E): MainError<E> {
	return asMainError<E>(convert(error));
}

/** Converts a value: an issue, `Issues`, or anything else unchanged. */
function convert(error: unknown): unknown {
	if (isSchemaIssue(error)) return toMainIssue(error);
	if (isIssues(error)) return toMainIssues(error);

	return error;
}

/** Converts every entry's error of `Issues`. */
function toMainIssues(list: Issues<unknown>): Issues<unknown> {
	const located = ({ path, error }: Located<unknown>): Located<unknown> => {
		return { path, error: convert(error) };
	};
	const [first, ...rest] = entries(list);

	return new Issues([located(first), ...rest.map(located)]);
}

/** Converts an issue, and an `InvalidUnion`'s branches with it. */
function toMainIssue(issue: MiniSchemaIssue): SchemaIssue {
	if (isInvalidUnion(issue)) {
		const details = union(issue);

		return InvalidUnion({
			...details,
			branches: details.branches.map(toMainIssues),
		});
	}

	return SchemaIssue.fromMini(issue);
}

/**
 * Types a converted error. `convert` maps exactly the positions
 * {@linkcode MainError} respells, but a conditional type over a generic `E`
 * can't be proven from the runtime checks, so this one cast restores it.
 */
function asMainError<E>(value: unknown): MainError<E> {
	return value as MainError<E>;
}
