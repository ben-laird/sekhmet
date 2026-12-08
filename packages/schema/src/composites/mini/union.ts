/**
 * The union composite: {@linkcode union} builds a schema that accepts what any
 * of its options accepts, trying them in order, with its
 * {@linkcode UnionInput} type and {@linkcode UnionView}.
 *
 * @module
 */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { fromError, type Issues, toIssues } from "@/src/core/mini/issues.ts";
import { proceed, settled } from "@/src/core/mini/parsing.ts";
import {
	type AnySchema,
	type Input,
	type Output,
	type ParseOptions,
	parse,
	type Schema,
} from "@/src/core/mini/schema.ts";
import { viewed } from "@/src/core/mini/view.ts";
import { InvalidUnion, type SchemaIssue } from "@/src/issue/mini/core.ts";
import { UnionNode } from "@/src/node/mini/core.ts";
import type { Child, Parsed } from "./collect.ts";

/**
 * The input a union schema accepts: every option is tried with the same
 * value, so it must suit them all (the intersection of their inputs).
 *
 * @template T The option schemas
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { UnionInput } from "@sekhmet/schema/composites/mini";
 * import type { Schema } from "@sekhmet/schema/core/mini";
 *
 * type Loose = UnionInput<[Schema<unknown, string, Error>, Schema<unknown, number, Error>]>;
 * type Typed = UnionInput<[Schema<string, string, Error>, Schema<unknown, number, Error>]>;
 *
 * assertType<IsExact<Loose, unknown>>(true);
 * assertType<IsExact<Typed, string>>(true);
 * ```
 */
export type UnionInput<T extends readonly AnySchema[]> = {
	[K in keyof T]: (input: Input<T[K]>) => void;
}[number] extends (input: infer I) => void
	? I
	: never;

/**
 * A view of a union schema's options: `options` is the tuple passed.
 *
 * @template T The option schemas
 *
 * @example
 * ```ts
 * import { assertStrictEquals } from "@std/assert";
 * import { union } from "@sekhmet/schema/composites/mini";
 * import { number, string } from "@sekhmet/schema/primitives/mini";
 *
 * const text = string();
 * const either = union([text, number()]);
 *
 * assertStrictEquals(either.options[0], text);
 * ```
 */
export interface UnionView<T extends readonly AnySchema[]> {
	/** The option schemas, in the order they are tried, as passed. */
	readonly options: T;
}

/**
 * Creates a schema that accepts what any of `options` accepts. The options
 * are tried in order and the first that succeeds wins; later options are
 * not run. When none succeeds, the union fails with one `InvalidUnion`
 * issue at the root, carrying each option's issues in order.
 *
 * The result's view (`.options`) is `options`, as passed.
 *
 * @template T The option schemas
 * @param options The schemas to try, in order
 * @returns A schema for any of `options`, viewing `options`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok, Err, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { unwrap as unwrapOutcome } from "@sekhmet/panic/outcome/mini";
 * import { union } from "@sekhmet/schema/composites/mini";
 * import { entries, parse, parseSync, Schema } from "@sekhmet/schema/core/mini";
 * import { formatIssue } from "@sekhmet/schema/issue/mini";
 * import { wait } from "@sekhmet/vow/mini";
 *
 * const panics = definePanicRuntime();
 *
 * const text = new Schema({
 * 	parse: (input: unknown) => {
 * 		return typeof input === "string" ? Ok(input) : Err("not text");
 * 	},
 * });
 * const count = new Schema({
 * 	parse: (input: unknown) => {
 * 		return typeof input === "number" ? Ok(input) : Err("not a number");
 * 	},
 * });
 * const textOrCount = union([text, count]);
 *
 * assertEquals(unwrap(parseSync(textOrCount, { input: 3, panics })), 3);
 *
 * const [{ error }] = entries(
 * 	unwrapErr(unwrapOutcome(await wait(parse(textOrCount, { input: null, panics })))),
 * );
 * assertEquals(formatIssue(error), "Invalid input: no union branch matched");
 * ```
 */
export function union<const T extends readonly [AnySchema, ...AnySchema[]]>(
	options: T,
): Schema<UnionInput<T>, Output<T[number]>, Issues<SchemaIssue>> & UnionView<T>;
export function union(
	options: readonly [Child, ...Child[]],
): Schema<unknown, unknown, Issues<unknown>> &
	UnionView<readonly [Child, ...Child[]]> {
	return viewed({
		init: {
			run: ({ input, panics }: ParseOptions<unknown>): Parsed => {
				const attempt = ({
					index,
					failures,
				}: {
					index: number;
					failures: readonly Issues<unknown>[];
				}): Parsed => {
					const option = options[index];
					if (option === undefined) {
						return settled(
							Err(fromError(InvalidUnion({ input, branches: failures }))),
						);
					}

					return proceed(parse(option, { input, panics }), {
						panics,
						Ok: (output) => settled(Ok(output)),
						Err: (error) => {
							return attempt({
								index: index + 1,
								failures: [...failures, toIssues(error)],
							});
						},
					});
				};

				return attempt({ index: 0, failures: [] });
			},
			node: UnionNode({ options }),
		},
		view: { options },
	});
}
