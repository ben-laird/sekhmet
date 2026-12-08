/**
 * Reading a schema's structure: {@linkcode nodeOf} reads a schema's
 * {@linkcode SchemaNode}, and {@linkcode children} walks it.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Shape } from "@/src/composites/mini/object.ts";
import { type AnySchema, Schema } from "@/src/core/mini/schema.ts";
import type { SchemaNode } from "./core.ts";

/**
 * A schema's node: what it is, as data.
 *
 * @param schema The schema to read
 * @returns The node it was built with
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unionKinds } from "@sekhmet/enum/core/mini/exit";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { nodeOf } from "@sekhmet/schema/node/mini";
 *
 * const anything = new Schema({ parse: (input: unknown) => Ok(input) });
 *
 * assertEquals(unionKinds(nodeOf(anything)), "OpaqueNode");
 * ```
 */
export function nodeOf(schema: AnySchema): SchemaNode {
	return getStructParams(schema).node;
}

/**
 * The schema of a shape's value: the schema itself, or a field entry's. A
 * schema is told apart with `instanceof`, as `object` does, so a schema
 * with a view is never read as a field entry.
 */
function fieldSchema(entry: Shape[string]): AnySchema {
	if (entry instanceof Schema) return entry;

	return entry.schema;
}

/**
 * The schemas a node is built from, in order: a wrapper's or transform's
 * inner schema, a composite's children (an object's fields in key order, a
 * record's key then value, a discriminated union's options), a pipe's two
 * schemas, a `CustomNode`'s children. A `LeafNode` or `OpaqueNode` has none,
 * and neither has `LazyNode`: its schema is reached by calling its getter, so a
 * walk over `children` always ends, even on a recursive schema.
 *
 * @param node The node
 * @returns The schemas it is built from
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { map, pipe, Schema } from "@sekhmet/schema/core/mini";
 * import { children, nodeOf } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 * const length = new Schema({ parse: (input: string) => Ok(input.length) });
 *
 * assertEquals(children(nodeOf(text)), []);
 * assertEquals(children(nodeOf(pipe(text, length))), [text, length]);
 * assertEquals(children(nodeOf(map(text, (s) => s.trim()))), [text]);
 * ```
 */
export function children(node: SchemaNode): readonly AnySchema[] {
	return match(node)<readonly AnySchema[]>({
		OpaqueNode: () => [],
		LeafNode: () => [],
		OptionalNode: ({ inner }) => [inner],
		NullableNode: ({ inner }) => [inner],
		ObjectNode: ({ shape }) => Object.values(shape).map(fieldSchema),
		ArrayNode: ({ item }) => [item],
		TupleNode: ({ items }) => items,
		RecordNode: ({ key, value }) => [key, value],
		UnionNode: ({ options }) => options,
		DiscriminatedUnionNode: ({ options }) => Object.values(options),
		LazyNode: () => [],
		TransformNode: ({ inner }) => [inner],
		PipeNode: ({ inner, next }) => [inner, next],
		ReadonlyNode: ({ inner }) => [inner],
		CustomNode: (details) => details.children,
	});
}
