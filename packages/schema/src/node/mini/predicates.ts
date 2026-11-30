/**
 * Testing a SchemaNode: an `is…` predicate per variant, each narrowing it to
 * that variant, and an `is…And` form for each variant with details that also
 * tests them.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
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
	SchemaNodeVariants,
	TransformDetails,
	TupleDetails,
	UnionDetails,
	WrapperDetails,
} from "./core.ts";

/**
 * Checks whether a node is `OpaqueNode`: a schema that records no structure: what `new Schema({ parse })` gets by default.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `OpaqueNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpaqueNode, LeafNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isOpaqueNode(OpaqueNode()), true, "a OpaqueNode should be one");
 * assertEquals(isOpaqueNode(LeafNode({ type: "null" })), false, "another kind should not be");
 * ```
 */
export function isOpaqueNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "OpaqueNode">> & SchemaNode {
	return isolate(self, "OpaqueNode");
}

/**
 * Checks whether a node is `LeafNode`: a built-in leaf schema, with its options as passed.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `LeafNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLeafNode, LeafNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isLeafNode(LeafNode({ type: "string", options: { minLength: 1 } })), true, "a LeafNode should be one");
 * assertEquals(isLeafNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isLeafNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "LeafNode">> & SchemaNode {
	return isolate(self, "LeafNode");
}

/**
 * Checks whether a node is `LeafNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `LeafNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLeafNodeAnd, LeafNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(
 * 	isLeafNodeAnd(LeafNode({ type: "string", options: { minLength: 1 } }), (details) => details !== undefined),
 * 	true,
 * 	"a LeafNode whose details pass should hold",
 * );
 * assertEquals(isLeafNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isLeafNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "LeafNode">> & SchemaNode,
	predicate: (leafNodeDetails: LeafDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `LeafNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `LeafNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `LeafNode` and the predicate holds
 */
export function isLeafNodeAnd(
	self: SchemaNode,
	predicate: (leafNodeDetails: LeafDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "LeafNode">> & SchemaNode;
export function isLeafNodeAnd(
	self: SchemaNode,
	predicate: (leafNodeDetails: LeafDetails) => boolean,
): boolean {
	return isolateAnd(self, "LeafNode", predicate);
}

/**
 * Checks whether a node is `OptionalNode`: `optional` of a schema.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `OptionalNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOptionalNode, OpaqueNode, OptionalNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isOptionalNode(OptionalNode({ inner: text })), true, "a OptionalNode should be one");
 * assertEquals(isOptionalNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isOptionalNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "OptionalNode">> & SchemaNode {
	return isolate(self, "OptionalNode");
}

/**
 * Checks whether a node is `OptionalNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `OptionalNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOptionalNodeAnd, OpaqueNode, OptionalNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isOptionalNodeAnd(OptionalNode({ inner: text }), (details) => details !== undefined),
 * 	true,
 * 	"a OptionalNode whose details pass should hold",
 * );
 * assertEquals(isOptionalNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isOptionalNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "OptionalNode">> & SchemaNode,
	predicate: (optionalNodeDetails: WrapperDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `OptionalNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `OptionalNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `OptionalNode` and the predicate holds
 */
export function isOptionalNodeAnd(
	self: SchemaNode,
	predicate: (optionalNodeDetails: WrapperDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "OptionalNode">> & SchemaNode;
export function isOptionalNodeAnd(
	self: SchemaNode,
	predicate: (optionalNodeDetails: WrapperDetails) => boolean,
): boolean {
	return isolateAnd(self, "OptionalNode", predicate);
}

/**
 * Checks whether a node is `NullableNode`: `nullable` of a schema.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `NullableNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNullableNode, NullableNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isNullableNode(NullableNode({ inner: text })), true, "a NullableNode should be one");
 * assertEquals(isNullableNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isNullableNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "NullableNode">> & SchemaNode {
	return isolate(self, "NullableNode");
}

/**
 * Checks whether a node is `NullableNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `NullableNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNullableNodeAnd, NullableNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isNullableNodeAnd(NullableNode({ inner: text }), (details) => details !== undefined),
 * 	true,
 * 	"a NullableNode whose details pass should hold",
 * );
 * assertEquals(isNullableNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isNullableNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "NullableNode">> & SchemaNode,
	predicate: (nullableNodeDetails: WrapperDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `NullableNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `NullableNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `NullableNode` and the predicate holds
 */
export function isNullableNodeAnd(
	self: SchemaNode,
	predicate: (nullableNodeDetails: WrapperDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "NullableNode">> & SchemaNode;
export function isNullableNodeAnd(
	self: SchemaNode,
	predicate: (nullableNodeDetails: WrapperDetails) => boolean,
): boolean {
	return isolateAnd(self, "NullableNode", predicate);
}

/**
 * Checks whether a node is `ObjectNode`: an `object` schema, with its shape and unknown-key mode.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `ObjectNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isObjectNode, ObjectNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isObjectNode(ObjectNode({ shape: { name: text }, unknownKeys: undefined })), true, "a ObjectNode should be one");
 * assertEquals(isObjectNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isObjectNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "ObjectNode">> & SchemaNode {
	return isolate(self, "ObjectNode");
}

/**
 * Checks whether a node is `ObjectNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ObjectNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isObjectNodeAnd, ObjectNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isObjectNodeAnd(ObjectNode({ shape: { name: text }, unknownKeys: undefined }), (details) => details !== undefined),
 * 	true,
 * 	"a ObjectNode whose details pass should hold",
 * );
 * assertEquals(isObjectNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isObjectNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "ObjectNode">> & SchemaNode,
	predicate: (objectNodeDetails: ObjectDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `ObjectNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `ObjectNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ObjectNode` and the predicate holds
 */
export function isObjectNodeAnd(
	self: SchemaNode,
	predicate: (objectNodeDetails: ObjectDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "ObjectNode">> & SchemaNode;
export function isObjectNodeAnd(
	self: SchemaNode,
	predicate: (objectNodeDetails: ObjectDetails) => boolean,
): boolean {
	return isolateAnd(self, "ObjectNode", predicate);
}

/**
 * Checks whether a node is `ArrayNode`: an `array` schema, with its item schema and length bounds.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `ArrayNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ArrayNode, isArrayNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isArrayNode(ArrayNode({ item: text, minItems: 1, maxItems: undefined })), true, "a ArrayNode should be one");
 * assertEquals(isArrayNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isArrayNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "ArrayNode">> & SchemaNode {
	return isolate(self, "ArrayNode");
}

/**
 * Checks whether a node is `ArrayNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ArrayNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { ArrayNode, isArrayNodeAnd, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isArrayNodeAnd(ArrayNode({ item: text, minItems: 1, maxItems: undefined }), (details) => details !== undefined),
 * 	true,
 * 	"a ArrayNode whose details pass should hold",
 * );
 * assertEquals(isArrayNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isArrayNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "ArrayNode">> & SchemaNode,
	predicate: (arrayNodeDetails: ArrayDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `ArrayNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `ArrayNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ArrayNode` and the predicate holds
 */
export function isArrayNodeAnd(
	self: SchemaNode,
	predicate: (arrayNodeDetails: ArrayDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "ArrayNode">> & SchemaNode;
export function isArrayNodeAnd(
	self: SchemaNode,
	predicate: (arrayNodeDetails: ArrayDetails) => boolean,
): boolean {
	return isolateAnd(self, "ArrayNode", predicate);
}

/**
 * Checks whether a node is `TupleNode`: a `tuple` schema, with each element's schema.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `TupleNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTupleNode, OpaqueNode, TupleNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isTupleNode(TupleNode({ items: [text, text] })), true, "a TupleNode should be one");
 * assertEquals(isTupleNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isTupleNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "TupleNode">> & SchemaNode {
	return isolate(self, "TupleNode");
}

/**
 * Checks whether a node is `TupleNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `TupleNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTupleNodeAnd, OpaqueNode, TupleNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isTupleNodeAnd(TupleNode({ items: [text, text] }), (details) => details !== undefined),
 * 	true,
 * 	"a TupleNode whose details pass should hold",
 * );
 * assertEquals(isTupleNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isTupleNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "TupleNode">> & SchemaNode,
	predicate: (tupleNodeDetails: TupleDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `TupleNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `TupleNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `TupleNode` and the predicate holds
 */
export function isTupleNodeAnd(
	self: SchemaNode,
	predicate: (tupleNodeDetails: TupleDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "TupleNode">> & SchemaNode;
export function isTupleNodeAnd(
	self: SchemaNode,
	predicate: (tupleNodeDetails: TupleDetails) => boolean,
): boolean {
	return isolateAnd(self, "TupleNode", predicate);
}

/**
 * Checks whether a node is `RecordNode`: a `record` schema, with its key and value schemas.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `RecordNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRecordNode, OpaqueNode, RecordNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isRecordNode(RecordNode({ key: text, value: text })), true, "a RecordNode should be one");
 * assertEquals(isRecordNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isRecordNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "RecordNode">> & SchemaNode {
	return isolate(self, "RecordNode");
}

/**
 * Checks whether a node is `RecordNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `RecordNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isRecordNodeAnd, OpaqueNode, RecordNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isRecordNodeAnd(RecordNode({ key: text, value: text }), (details) => details !== undefined),
 * 	true,
 * 	"a RecordNode whose details pass should hold",
 * );
 * assertEquals(isRecordNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isRecordNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "RecordNode">> & SchemaNode,
	predicate: (recordNodeDetails: RecordDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `RecordNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `RecordNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `RecordNode` and the predicate holds
 */
export function isRecordNodeAnd(
	self: SchemaNode,
	predicate: (recordNodeDetails: RecordDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "RecordNode">> & SchemaNode;
export function isRecordNodeAnd(
	self: SchemaNode,
	predicate: (recordNodeDetails: RecordDetails) => boolean,
): boolean {
	return isolateAnd(self, "RecordNode", predicate);
}

/**
 * Checks whether a node is `UnionNode`: a `union` schema, with the schemas it tries.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `UnionNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUnionNode, OpaqueNode, UnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isUnionNode(UnionNode({ options: [text, text] })), true, "a UnionNode should be one");
 * assertEquals(isUnionNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isUnionNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "UnionNode">> & SchemaNode {
	return isolate(self, "UnionNode");
}

/**
 * Checks whether a node is `UnionNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `UnionNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUnionNodeAnd, OpaqueNode, UnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isUnionNodeAnd(UnionNode({ options: [text, text] }), (details) => details !== undefined),
 * 	true,
 * 	"a UnionNode whose details pass should hold",
 * );
 * assertEquals(isUnionNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isUnionNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "UnionNode">> & SchemaNode,
	predicate: (unionNodeDetails: UnionDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `UnionNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `UnionNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `UnionNode` and the predicate holds
 */
export function isUnionNodeAnd(
	self: SchemaNode,
	predicate: (unionNodeDetails: UnionDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "UnionNode">> & SchemaNode;
export function isUnionNodeAnd(
	self: SchemaNode,
	predicate: (unionNodeDetails: UnionDetails) => boolean,
): boolean {
	return isolateAnd(self, "UnionNode", predicate);
}

/**
 * Checks whether a node is `DiscriminatedUnionNode`: a `discriminatedUnion` schema, with its key and options.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `DiscriminatedUnionNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DiscriminatedUnionNode, isDiscriminatedUnionNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isDiscriminatedUnionNode(DiscriminatedUnionNode({ key: "type", options: { text } })), true, "a DiscriminatedUnionNode should be one");
 * assertEquals(isDiscriminatedUnionNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isDiscriminatedUnionNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "DiscriminatedUnionNode">> &
	SchemaNode {
	return isolate(self, "DiscriminatedUnionNode");
}

/**
 * Checks whether a node is `DiscriminatedUnionNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `DiscriminatedUnionNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DiscriminatedUnionNode, isDiscriminatedUnionNodeAnd, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isDiscriminatedUnionNodeAnd(DiscriminatedUnionNode({ key: "type", options: { text } }), (details) => details !== undefined),
 * 	true,
 * 	"a DiscriminatedUnionNode whose details pass should hold",
 * );
 * assertEquals(isDiscriminatedUnionNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isDiscriminatedUnionNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "DiscriminatedUnionNode">> &
		SchemaNode,
	predicate: (
		discriminatedUnionNodeDetails: DiscriminatedUnionDetails,
	) => boolean,
): boolean;
/**
 * Checks whether a node is `DiscriminatedUnionNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `DiscriminatedUnionNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `DiscriminatedUnionNode` and the predicate holds
 */
export function isDiscriminatedUnionNodeAnd(
	self: SchemaNode,
	predicate: (
		discriminatedUnionNodeDetails: DiscriminatedUnionDetails,
	) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "DiscriminatedUnionNode">> &
	SchemaNode;
export function isDiscriminatedUnionNodeAnd(
	self: SchemaNode,
	predicate: (
		discriminatedUnionNodeDetails: DiscriminatedUnionDetails,
	) => boolean,
): boolean {
	return isolateAnd(self, "DiscriminatedUnionNode", predicate);
}

/**
 * Checks whether a node is `LazyNode`: a `lazy` schema, with the getter of the schema it defers to.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `LazyNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLazyNode, LazyNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isLazyNode(LazyNode({ getter: () => text })), true, "a LazyNode should be one");
 * assertEquals(isLazyNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isLazyNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "LazyNode">> & SchemaNode {
	return isolate(self, "LazyNode");
}

/**
 * Checks whether a node is `LazyNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `LazyNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLazyNodeAnd, LazyNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isLazyNodeAnd(LazyNode({ getter: () => text }), (details) => details !== undefined),
 * 	true,
 * 	"a LazyNode whose details pass should hold",
 * );
 * assertEquals(isLazyNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isLazyNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "LazyNode">> & SchemaNode,
	predicate: (lazyNodeDetails: LazyDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `LazyNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `LazyNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `LazyNode` and the predicate holds
 */
export function isLazyNodeAnd(
	self: SchemaNode,
	predicate: (lazyNodeDetails: LazyDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "LazyNode">> & SchemaNode;
export function isLazyNodeAnd(
	self: SchemaNode,
	predicate: (lazyNodeDetails: LazyDetails) => boolean,
): boolean {
	return isolateAnd(self, "LazyNode", predicate);
}

/**
 * Checks whether a node is `TransformNode`: a transform of a schema, with the transform's name.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `TransformNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTransformNode, OpaqueNode, TransformNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isTransformNode(TransformNode({ step: "map", inner: text })), true, "a TransformNode should be one");
 * assertEquals(isTransformNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isTransformNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "TransformNode">> & SchemaNode {
	return isolate(self, "TransformNode");
}

/**
 * Checks whether a node is `TransformNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `TransformNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isTransformNodeAnd, OpaqueNode, TransformNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isTransformNodeAnd(TransformNode({ step: "map", inner: text }), (details) => details !== undefined),
 * 	true,
 * 	"a TransformNode whose details pass should hold",
 * );
 * assertEquals(isTransformNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isTransformNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "TransformNode">> & SchemaNode,
	predicate: (transformNodeDetails: TransformDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `TransformNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `TransformNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `TransformNode` and the predicate holds
 */
export function isTransformNodeAnd(
	self: SchemaNode,
	predicate: (transformNodeDetails: TransformDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "TransformNode">> & SchemaNode;
export function isTransformNodeAnd(
	self: SchemaNode,
	predicate: (transformNodeDetails: TransformDetails) => boolean,
): boolean {
	return isolateAnd(self, "TransformNode", predicate);
}

/**
 * Checks whether a node is `PipeNode`: a `pipe` of two schemas: the one that parses first, and the next.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `PipeNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPipeNode, OpaqueNode, PipeNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isPipeNode(PipeNode({ inner: text, next: text })), true, "a PipeNode should be one");
 * assertEquals(isPipeNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isPipeNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "PipeNode">> & SchemaNode {
	return isolate(self, "PipeNode");
}

/**
 * Checks whether a node is `PipeNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `PipeNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isPipeNodeAnd, OpaqueNode, PipeNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isPipeNodeAnd(PipeNode({ inner: text, next: text }), (details) => details !== undefined),
 * 	true,
 * 	"a PipeNode whose details pass should hold",
 * );
 * assertEquals(isPipeNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isPipeNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "PipeNode">> & SchemaNode,
	predicate: (pipeNodeDetails: PipeDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `PipeNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `PipeNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `PipeNode` and the predicate holds
 */
export function isPipeNodeAnd(
	self: SchemaNode,
	predicate: (pipeNodeDetails: PipeDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "PipeNode">> & SchemaNode;
export function isPipeNodeAnd(
	self: SchemaNode,
	predicate: (pipeNodeDetails: PipeDetails) => boolean,
): boolean {
	return isolateAnd(self, "PipeNode", predicate);
}

/**
 * Checks whether a node is `ReadonlyNode`: `readonly` of a schema.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `ReadonlyNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReadonlyNode, OpaqueNode, ReadonlyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isReadonlyNode(ReadonlyNode({ inner: text })), true, "a ReadonlyNode should be one");
 * assertEquals(isReadonlyNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isReadonlyNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "ReadonlyNode">> & SchemaNode {
	return isolate(self, "ReadonlyNode");
}

/**
 * Checks whether a node is `ReadonlyNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ReadonlyNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isReadonlyNodeAnd, OpaqueNode, ReadonlyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isReadonlyNodeAnd(ReadonlyNode({ inner: text }), (details) => details !== undefined),
 * 	true,
 * 	"a ReadonlyNode whose details pass should hold",
 * );
 * assertEquals(isReadonlyNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isReadonlyNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "ReadonlyNode">> & SchemaNode,
	predicate: (readonlyNodeDetails: WrapperDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `ReadonlyNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `ReadonlyNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `ReadonlyNode` and the predicate holds
 */
export function isReadonlyNodeAnd(
	self: SchemaNode,
	predicate: (readonlyNodeDetails: WrapperDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "ReadonlyNode">> & SchemaNode;
export function isReadonlyNodeAnd(
	self: SchemaNode,
	predicate: (readonlyNodeDetails: WrapperDetails) => boolean,
): boolean {
	return isolateAnd(self, "ReadonlyNode", predicate);
}

/**
 * Checks whether a node is `CustomNode`: a schema built outside this package, of a kind defined with `nodeKind`.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The node to check
 * @returns Whether it is `CustomNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNode, CustomNodeDetails, isCustomNode, nodeKind, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isCustomNode(CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] }))), true, "a CustomNode should be one");
 * assertEquals(isCustomNode(OpaqueNode()), false, "another kind should not be");
 * ```
 */
export function isCustomNode(
	self: SchemaNode,
): self is Enum<Isolate<SchemaNodeVariants, "CustomNode">> & SchemaNode {
	return isolate(self, "CustomNode");
}

/**
 * Checks whether a node is `CustomNode` with details that satisfy a
 * predicate.
 *
 * On a node already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `CustomNode` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNode, CustomNodeDetails, isCustomNodeAnd, nodeKind, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(
 * 	isCustomNodeAnd(CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] })), (details) => details !== undefined),
 * 	true,
 * 	"a CustomNode whose details pass should hold",
 * );
 * assertEquals(isCustomNodeAnd(OpaqueNode(), () => true), false, "another kind should not hold");
 * ```
 */
export function isCustomNodeAnd(
	self: Enum<Isolate<SchemaNodeVariants, "CustomNode">> & SchemaNode,
	predicate: (customNodeDetails: CustomNodeDetails) => boolean,
): boolean;
/**
 * Checks whether a node is `CustomNode` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * node not yet narrowed to `CustomNode`.
 *
 * @param self The node to check
 * @param predicate Tests the details
 * @returns Whether it is `CustomNode` and the predicate holds
 */
export function isCustomNodeAnd(
	self: SchemaNode,
	predicate: (customNodeDetails: CustomNodeDetails) => boolean,
): self is Enum<Isolate<SchemaNodeVariants, "CustomNode">> & SchemaNode;
export function isCustomNodeAnd(
	self: SchemaNode,
	predicate: (customNodeDetails: CustomNodeDetails) => boolean,
): boolean {
	return isolateAnd(self, "CustomNode", predicate);
}
