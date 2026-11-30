/**
 * The null primitive: {@linkcode null_} builds a schema that accepts only
 * `null`.
 *
 * @module
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { Schema } from "@/src/core/mini/schema.ts";
import { InvalidType, type SchemaIssue } from "@/src/issue/mini/core.ts";
import { LeafNode } from "@/src/node/mini/core.ts";

/**
 * Creates a schema that accepts only `null`, failing with an `InvalidType`
 * issue otherwise (`undefined` included).
 *
 * Named `null_` because `null` is a reserved word; the trailing underscore
 * is the usual escape for a keyword.
 *
 * @returns A schema accepting only `null`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isErr, isOk } from "@sekhmet/enum/result/mini";
 * import { parseSync } from "@sekhmet/schema/core/mini";
 * import { null_ } from "@sekhmet/schema/primitives/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 *
 * const panics = definePanicRuntime();
 *
 * assertEquals(isOk(parseSync(null_(), { input: null, panics })), true);
 * assertEquals(isErr(parseSync(null_(), { input: undefined, panics })), true);
 * ```
 */
export function null_(): Schema<unknown, null, SchemaIssue> {
	return new Schema({
		parse: (input): Result<null, SchemaIssue> => {
			if (input === null) return Ok(input);

			return Err(InvalidType({ input, expected: "null" }));
		},
		node: LeafNode({ type: "null" }),
	});
}
