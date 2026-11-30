/**
 * Reading a SchemaNode's details as an `Option`: a `…Details` accessor per
 * variant with details.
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
 * import { LeafNode, leafNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(leafNodeDetails(LeafNode({ type: "string", options: { minLength: 1 } }))), true, "a LeafNode should have its details");
 * assertEquals(isNone(leafNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function leafNodeDetails(self: SchemaNode): Option<LeafDetails> {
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
 * import { OpaqueNode, OptionalNode, optionalNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(optionalNodeDetails(OptionalNode({ inner: text }))), true, "a OptionalNode should have its details");
 * assertEquals(isNone(optionalNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function optionalNodeDetails(self: SchemaNode): Option<WrapperDetails> {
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
 * import { NullableNode, nullableNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(nullableNodeDetails(NullableNode({ inner: text }))), true, "a NullableNode should have its details");
 * assertEquals(isNone(nullableNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function nullableNodeDetails(self: SchemaNode): Option<WrapperDetails> {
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
 * import { ObjectNode, objectNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(objectNodeDetails(ObjectNode({ shape: { name: text }, unknownKeys: undefined }))), true, "a ObjectNode should have its details");
 * assertEquals(isNone(objectNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function objectNodeDetails(self: SchemaNode): Option<ObjectDetails> {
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
 * import { ArrayNode, arrayNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(arrayNodeDetails(ArrayNode({ item: text, minItems: 1, maxItems: undefined }))), true, "a ArrayNode should have its details");
 * assertEquals(isNone(arrayNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function arrayNodeDetails(self: SchemaNode): Option<ArrayDetails> {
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
 * import { OpaqueNode, TupleNode, tupleNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(tupleNodeDetails(TupleNode({ items: [text, text] }))), true, "a TupleNode should have its details");
 * assertEquals(isNone(tupleNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function tupleNodeDetails(self: SchemaNode): Option<TupleDetails> {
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
 * import { OpaqueNode, RecordNode, recordNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(recordNodeDetails(RecordNode({ key: text, value: text }))), true, "a RecordNode should have its details");
 * assertEquals(isNone(recordNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function recordNodeDetails(self: SchemaNode): Option<RecordDetails> {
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
 * import { OpaqueNode, UnionNode, unionNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(unionNodeDetails(UnionNode({ options: [text, text] }))), true, "a UnionNode should have its details");
 * assertEquals(isNone(unionNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function unionNodeDetails(self: SchemaNode): Option<UnionDetails> {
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
 * import { DiscriminatedUnionNode, discriminatedUnionNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(discriminatedUnionNodeDetails(DiscriminatedUnionNode({ key: "type", options: { text } }))), true, "a DiscriminatedUnionNode should have its details");
 * assertEquals(isNone(discriminatedUnionNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function discriminatedUnionNodeDetails(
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
 * import { LazyNode, lazyNodeDetails, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(lazyNodeDetails(LazyNode({ getter: () => text }))), true, "a LazyNode should have its details");
 * assertEquals(isNone(lazyNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function lazyNodeDetails(self: SchemaNode): Option<LazyDetails> {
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
 * import { OpaqueNode, TransformNode, transformNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(transformNodeDetails(TransformNode({ step: "map", inner: text }))), true, "a TransformNode should have its details");
 * assertEquals(isNone(transformNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function transformNodeDetails(
	self: SchemaNode,
): Option<TransformDetails> {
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
 * import { OpaqueNode, PipeNode, pipeNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(pipeNodeDetails(PipeNode({ inner: text, next: text }))), true, "a PipeNode should have its details");
 * assertEquals(isNone(pipeNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function pipeNodeDetails(self: SchemaNode): Option<PipeDetails> {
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
 * import { OpaqueNode, ReadonlyNode, readonlyNodeDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isSome(readonlyNodeDetails(ReadonlyNode({ inner: text }))), true, "a ReadonlyNode should have its details");
 * assertEquals(isNone(readonlyNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function readonlyNodeDetails(self: SchemaNode): Option<WrapperDetails> {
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
 * import { CustomNode, CustomNodeDetails, customNodeDetails, nodeKind, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(customNodeDetails(CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] })))), true, "a CustomNode should have its details");
 * assertEquals(isNone(customNodeDetails(OpaqueNode())), true, "another kind should have none");
 * ```
 */
export function customNodeDetails(self: SchemaNode): Option<CustomNodeDetails> {
	if (isolate(self, "CustomNode")) return Some(union(self));

	return None();
}
