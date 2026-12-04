/**
 * Type guards from schemas: {@linkcode is} turns a schema into a curried
 * predicate that narrows its input when the schema parses it.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { issue as panicCause } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import type { PanicBoundary } from "@sekhmet/panic/mini/runtime";
import { type AnySchema, parseSync, type Schema } from "./schema.ts";

/**
 * The facts of a `schema/AsyncGuard` issue: the schema the guard was made
 * from, which parsed asynchronously.
 */
interface AsyncGuardInfo {
	readonly schema: AnySchema;
}

/**
 * Turns a schema into a type guard: `is(schema, { panics })(input)` is `true` when
 * `schema` parses `input` successfully, narrowing `input` to `O & I`. Curried,
 * so the guard feeds `Array.prototype.filter`, an `if`, or a
 * `filter({ predicate })`.
 *
 * **Sound only for schemas that don't transform**, whose output is the input
 * itself (output ⊆ input); TypeScript can't express that constraint. The
 * guard reports that the schema accepted `input`, then claims `input` is the
 * _output_. A transforming schema breaks that claim:
 *
 * - `string({ trim: true })` accepts `" a "` because its trimmed output
 *   `"a"` passes, so a check on the output (a length, a brand) says nothing
 *   about `input`.
 * - `number({ coerce: true })` accepts `"42"`, so the guard narrows a string
 *   to `number`.
 *
 * To use the output, parse instead (`parseSync`), and keep the value it
 * returns.
 *
 * The guard parses with `parseSync`, under `panics`. A schema that parses
 * asynchronously can't answer a synchronous guard, so it panics: using an
 * async schema as a guard is a programmer error, not a parse failure. What
 * is left of that abandoned parse runs under `panics`.
 *
 * @template I The input type
 * @template O The output type
 * @template E The error type
 * @param schema The schema the guard parses with; it must not transform
 * @param options `panics`, the panic runtime an abandoned async parse runs
 *   under
 * @returns A type guard narrowing its input to `O & I`
 * @throws {Panic} The guard throws `Panic (schema/AsyncGuard)`, whose cause is an issue holding
 *   `schema`, when `schema` parses asynchronously
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { is } from "@sekhmet/schema/core/mini";
 * import { string } from "@sekhmet/schema/primitives/mini";
 *
 * const panics = definePanicRuntime();
 * const values: unknown[] = ["a", 1, "b", null];
 * const strings: string[] = values.filter(is(string(), { panics }));
 *
 * assertEquals(strings, ["a", "b"]);
 * ```
 */
export function is<I, O, E>(
	schema: Schema<I, O, E>,
	options: { readonly panics: PanicBoundary },
): (input: I) => input is O & I {
	const { panics } = options;
	return (input): input is O & I => {
		return match(parseSync(schema, { input, panics }))<boolean>({
			Ok: () => true,
			Err: (error) => {
				return match(error)<boolean>({
					ParseError: () => false,
					UnexpectedAsyncParse: () => {
						const asyncGuard = panicCause<AsyncGuardInfo>({
							value: { schema },
							code: "schema/AsyncGuard",
							message: "A type guard's schema parsed asynchronously.",
						});

						return raiseToPanic(asyncGuard, {
							message:
								"is: the schema parsed asynchronously, but a type guard must be synchronous; parse with `parse` for an async schema",
						});
					},
				});
			},
		});
	};
}
