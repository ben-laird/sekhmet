/**
 * Reading a SchemaNode's details as an `Option`: an accessor per variant with
 * details, named for its kind in camelCase.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	ArrayDetails,
	CustomNodeDetails,
	DiscriminatedUnionDetails,
	LazyDetails,
	LeafDetails,
	ObjectDetails,
	PipeDetails,
	RecordDetails,
	SchemaNode,
	TransformDetails,
	TupleDetails,
	UnionDetails,
	WrapperDetails,
} from "./core.ts";

/**
 * The details of a `LeafNode` node: `Some` of them for `LeafNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `LeafNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { leafNode, LeafNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(leafNode(LeafNode({ type: "string", options: { minLength: 1 } }))), true, "a LeafNode should have its details");
 * assertEquals(isNone(leafNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function leafNode(self: SchemaNode): Option<LeafDetails> {
	if (isolate(self, "LeafNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `OptionalNode` node: `Some` of them for `OptionalNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `OptionalNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, OptionalNode, optionalNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(optionalNode(OptionalNode({ inner: text }))), true, "a OptionalNode should have its details");
 * assertEquals(isNone(optionalNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function optionalNode(self: SchemaNode): Option<WrapperDetails> {
	if (isolate(self, "OptionalNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `NullableNode` node: `Some` of them for `NullableNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `NullableNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { nullableNode, NullableNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(nullableNode(NullableNode({ inner: text }))), true, "a NullableNode should have its details");
 * assertEquals(isNone(nullableNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function nullableNode(self: SchemaNode): Option<WrapperDetails> {
	if (isolate(self, "NullableNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `ObjectNode` node: `Some` of them for `ObjectNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `ObjectNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ObjectNode, objectNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(objectNode(ObjectNode({ shape: { name: text }, unknownKeys: undefined }))), true, "a ObjectNode should have its details");
 * assertEquals(isNone(objectNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function objectNode(self: SchemaNode): Option<ObjectDetails> {
	if (isolate(self, "ObjectNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `ArrayNode` node: `Some` of them for `ArrayNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `ArrayNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ArrayNode, arrayNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(arrayNode(ArrayNode({ item: text, minItems: 1, maxItems: undefined }))), true, "a ArrayNode should have its details");
 * assertEquals(isNone(arrayNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function arrayNode(self: SchemaNode): Option<ArrayDetails> {
	if (isolate(self, "ArrayNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `TupleNode` node: `Some` of them for `TupleNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `TupleNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, tupleNode, TupleNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(tupleNode(TupleNode({ items: [text, text] }))), true, "a TupleNode should have its details");
 * assertEquals(isNone(tupleNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function tupleNode(self: SchemaNode): Option<TupleDetails> {
	if (isolate(self, "TupleNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `RecordNode` node: `Some` of them for `RecordNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `RecordNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, RecordNode, recordNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(recordNode(RecordNode({ key: text, value: text }))), true, "a RecordNode should have its details");
 * assertEquals(isNone(recordNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function recordNode(self: SchemaNode): Option<RecordDetails> {
	if (isolate(self, "RecordNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `UnionNode` node: `Some` of them for `UnionNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `UnionNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unionNode, UnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(unionNode(UnionNode({ options: [text, text] }))), true, "a UnionNode should have its details");
 * assertEquals(isNone(unionNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function unionNode(self: SchemaNode): Option<UnionDetails> {
	if (isolate(self, "UnionNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `DiscriminatedUnionNode` node: `Some` of them for `DiscriminatedUnionNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `DiscriminatedUnionNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DiscriminatedUnionNode, discriminatedUnionNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(discriminatedUnionNode(DiscriminatedUnionNode({ key: "type", options: { text } }))), true, "a DiscriminatedUnionNode should have its details");
 * assertEquals(isNone(discriminatedUnionNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function discriminatedUnionNode(
	self: SchemaNode,
): Option<DiscriminatedUnionDetails> {
	if (isolate(self, "DiscriminatedUnionNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `LazyNode` node: `Some` of them for `LazyNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `LazyNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { LazyNode, lazyNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(lazyNode(LazyNode({ getter: () => text }))), true, "a LazyNode should have its details");
 * assertEquals(isNone(lazyNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function lazyNode(self: SchemaNode): Option<LazyDetails> {
	if (isolate(self, "LazyNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `TransformNode` node: `Some` of them for `TransformNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `TransformNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, transformNode, TransformNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(transformNode(TransformNode({ step: "map", inner: text }))), true, "a TransformNode should have its details");
 * assertEquals(isNone(transformNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function transformNode(self: SchemaNode): Option<TransformDetails> {
	if (isolate(self, "TransformNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `PipeNode` node: `Some` of them for `PipeNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `PipeNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, pipeNode, PipeNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(pipeNode(PipeNode({ inner: text, next: text }))), true, "a PipeNode should have its details");
 * assertEquals(isNone(pipeNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function pipeNode(self: SchemaNode): Option<PipeDetails> {
	if (isolate(self, "PipeNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `ReadonlyNode` node: `Some` of them for `ReadonlyNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `ReadonlyNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, readonlyNode, ReadonlyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(readonlyNode(ReadonlyNode({ inner: text }))), true, "a ReadonlyNode should have its details");
 * assertEquals(isNone(readonlyNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function readonlyNode(self: SchemaNode): Option<WrapperDetails> {
	if (isolate(self, "ReadonlyNode")) return Some(union(self));

	return None();
}

/**
 * The details of a `CustomNode` node: `Some` of them for `CustomNode`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `CustomNode`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNode, customNode, CustomNodeDetails, nodeKind, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(customNode(CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] })))), true, "a CustomNode should have its details");
 * assertEquals(isNone(customNode(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function customNode(self: SchemaNode): Option<CustomNodeDetails> {
	if (isolate(self, "CustomNode")) return Some(union(self));

	return None();
}
