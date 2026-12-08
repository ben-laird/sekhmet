/**
 * The never primitive: {@linkcode never} builds a schema that rejects every
 * value.
 *
 * @module
 */

import { Err } from "@sekhmet/enum/result/mini";
import { Schema } from "@/src/core/mini/schema.ts";
import { InvalidType, type SchemaIssue } from "@/src/issue/mini/core.ts";
import { LeafNode } from "@/src/node/mini/core.ts";

/**
 * Creates a schema that rejects every value with an `InvalidType` issue
 * expecting `"never"`, so its output type is `never`. Use it to forbid a
 * field, or as the schema of a case that cannot occur.
 *
 * @returns A schema accepting nothing
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isErr } from "@sekhmet/enum/result/mini";
 * import { parseSync } from "@sekhmet/schema/core/mini";
 * import { never } from "@sekhmet/schema/primitives/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 *
 * const panics = definePanicRuntime();
 *
 * assertEquals(isErr(parseSync(never(), { input: undefined, panics })), true);
 * ```
 */
export function never(): Schema<unknown, never, SchemaIssue> {
	return new Schema({
		parse: (input) => Err(InvalidType({ input, expected: "never" })),
		node: LeafNode({ type: "never" }),
	});
}
