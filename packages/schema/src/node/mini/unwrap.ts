/**
 * Getting the details out of a SchemaNode: for each variant with details,
 * `expect…` and `unwrap…` return them and panic otherwise, and `unwrap…Or`
 * and `unwrap…OrElse` take a fallback. `OpaqueNode` holds nothing, so it has no unwraps.
 *
 * @module
 */

import { assertIsolated, isolate, union } from "@sekhmet/enum/core/mini";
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
 * Returns the details of `LeafNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `LeafNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectLeafNode, LeafNode, OpaqueNode, unwrapLeafNode } from "@sekhmet/schema/node/mini";
 *
 * const held = LeafNode({ type: "string", options: { minLength: 1 } });
 * const other = OpaqueNode();
 *
 * assertEquals(expectLeafNode(held, "must be LeafNode"), unwrapLeafNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectLeafNode(other, "must be LeafNode"),
 * 	Panic,
 * 	"must be LeafNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectLeafNode(self: SchemaNode, message: string): LeafDetails {
	assertIsolated(self, "LeafNode", message);

	return union(self);
}

/**
 * Returns the details of `LeafNode`, or panics otherwise. Prefer
 * {@linkcode expectLeafNode}, whose message says why it should be
 * `LeafNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapLeafNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectLeafNode, LeafNode, OpaqueNode, unwrapLeafNode } from "@sekhmet/schema/node/mini";
 *
 * const held = LeafNode({ type: "string", options: { minLength: 1 } });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapLeafNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapLeafNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapLeafNode(held), expectLeafNode(held, "must be LeafNode"), "it should give the details");
 * ```
 */
export function unwrapLeafNode(self: SchemaNode): LeafDetails {
	return expectLeafNode(self, "SchemaNode unwrapLeafNode failed!");
}

/**
 * Returns the details of `LeafNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `LeafNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type LeafDetails, OpaqueNode, unwrapLeafNodeOr } from "@sekhmet/schema/node/mini";
 *
 * const other = OpaqueNode();
 * const fallback: LeafDetails = { type: "string", options: { minLength: 1 } };
 *
 * assertEquals(unwrapLeafNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapLeafNodeOr(
	self: SchemaNode,
	fallback: LeafDetails,
): LeafDetails {
	if (isolate(self, "LeafNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `LeafNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `LeafNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type LeafDetails, OpaqueNode, unwrapLeafNodeOrElse } from "@sekhmet/schema/node/mini";
 *
 * const other = OpaqueNode();
 * const fallback: LeafDetails = { type: "string", options: { minLength: 1 } };
 *
 * assertEquals(unwrapLeafNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapLeafNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => LeafDetails,
): LeafDetails {
	if (isolate(self, "LeafNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `OptionalNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `OptionalNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectOptionalNode, OpaqueNode, OptionalNode, unwrapOptionalNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = OptionalNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectOptionalNode(held, "must be OptionalNode"), unwrapOptionalNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectOptionalNode(other, "must be OptionalNode"),
 * 	Panic,
 * 	"must be OptionalNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectOptionalNode(
	self: SchemaNode,
	message: string,
): WrapperDetails {
	assertIsolated(self, "OptionalNode", message);

	return union(self);
}

/**
 * Returns the details of `OptionalNode`, or panics otherwise. Prefer
 * {@linkcode expectOptionalNode}, whose message says why it should be
 * `OptionalNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapOptionalNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectOptionalNode, OpaqueNode, OptionalNode, unwrapOptionalNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = OptionalNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapOptionalNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapOptionalNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapOptionalNode(held), expectOptionalNode(held, "must be OptionalNode"), "it should give the details");
 * ```
 */
export function unwrapOptionalNode(self: SchemaNode): WrapperDetails {
	return expectOptionalNode(self, "SchemaNode unwrapOptionalNode failed!");
}

/**
 * Returns the details of `OptionalNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `OptionalNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapOptionalNodeOr, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapOptionalNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapOptionalNodeOr(
	self: SchemaNode,
	fallback: WrapperDetails,
): WrapperDetails {
	if (isolate(self, "OptionalNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `OptionalNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `OptionalNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapOptionalNodeOrElse, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapOptionalNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapOptionalNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => WrapperDetails,
): WrapperDetails {
	if (isolate(self, "OptionalNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `NullableNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `NullableNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectNullableNode, NullableNode, OpaqueNode, unwrapNullableNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = NullableNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectNullableNode(held, "must be NullableNode"), unwrapNullableNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectNullableNode(other, "must be NullableNode"),
 * 	Panic,
 * 	"must be NullableNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectNullableNode(
	self: SchemaNode,
	message: string,
): WrapperDetails {
	assertIsolated(self, "NullableNode", message);

	return union(self);
}

/**
 * Returns the details of `NullableNode`, or panics otherwise. Prefer
 * {@linkcode expectNullableNode}, whose message says why it should be
 * `NullableNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapNullableNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectNullableNode, NullableNode, OpaqueNode, unwrapNullableNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = NullableNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapNullableNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapNullableNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapNullableNode(held), expectNullableNode(held, "must be NullableNode"), "it should give the details");
 * ```
 */
export function unwrapNullableNode(self: SchemaNode): WrapperDetails {
	return expectNullableNode(self, "SchemaNode unwrapNullableNode failed!");
}

/**
 * Returns the details of `NullableNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `NullableNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapNullableNodeOr, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapNullableNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapNullableNodeOr(
	self: SchemaNode,
	fallback: WrapperDetails,
): WrapperDetails {
	if (isolate(self, "NullableNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `NullableNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `NullableNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapNullableNodeOrElse, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapNullableNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapNullableNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => WrapperDetails,
): WrapperDetails {
	if (isolate(self, "NullableNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `ObjectNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `ObjectNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectObjectNode, ObjectNode, OpaqueNode, unwrapObjectNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ObjectNode({ shape: { name: text }, unknownKeys: undefined });
 * const other = OpaqueNode();
 *
 * assertEquals(expectObjectNode(held, "must be ObjectNode"), unwrapObjectNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectObjectNode(other, "must be ObjectNode"),
 * 	Panic,
 * 	"must be ObjectNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectObjectNode(
	self: SchemaNode,
	message: string,
): ObjectDetails {
	assertIsolated(self, "ObjectNode", message);

	return union(self);
}

/**
 * Returns the details of `ObjectNode`, or panics otherwise. Prefer
 * {@linkcode expectObjectNode}, whose message says why it should be
 * `ObjectNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapObjectNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectObjectNode, ObjectNode, OpaqueNode, unwrapObjectNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ObjectNode({ shape: { name: text }, unknownKeys: undefined });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapObjectNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapObjectNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapObjectNode(held), expectObjectNode(held, "must be ObjectNode"), "it should give the details");
 * ```
 */
export function unwrapObjectNode(self: SchemaNode): ObjectDetails {
	return expectObjectNode(self, "SchemaNode unwrapObjectNode failed!");
}

/**
 * Returns the details of `ObjectNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `ObjectNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type ObjectDetails, OpaqueNode, unwrapObjectNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: ObjectDetails = { shape: { name: text }, unknownKeys: undefined };
 *
 * assertEquals(unwrapObjectNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapObjectNodeOr(
	self: SchemaNode,
	fallback: ObjectDetails,
): ObjectDetails {
	if (isolate(self, "ObjectNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `ObjectNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `ObjectNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type ObjectDetails, OpaqueNode, unwrapObjectNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: ObjectDetails = { shape: { name: text }, unknownKeys: undefined };
 *
 * assertEquals(unwrapObjectNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapObjectNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => ObjectDetails,
): ObjectDetails {
	if (isolate(self, "ObjectNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `ArrayNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `ArrayNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { ArrayNode, expectArrayNode, OpaqueNode, unwrapArrayNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ArrayNode({ item: text, minItems: 1, maxItems: undefined });
 * const other = OpaqueNode();
 *
 * assertEquals(expectArrayNode(held, "must be ArrayNode"), unwrapArrayNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectArrayNode(other, "must be ArrayNode"),
 * 	Panic,
 * 	"must be ArrayNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectArrayNode(
	self: SchemaNode,
	message: string,
): ArrayDetails {
	assertIsolated(self, "ArrayNode", message);

	return union(self);
}

/**
 * Returns the details of `ArrayNode`, or panics otherwise. Prefer
 * {@linkcode expectArrayNode}, whose message says why it should be
 * `ArrayNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapArrayNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { ArrayNode, expectArrayNode, OpaqueNode, unwrapArrayNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ArrayNode({ item: text, minItems: 1, maxItems: undefined });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapArrayNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapArrayNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapArrayNode(held), expectArrayNode(held, "must be ArrayNode"), "it should give the details");
 * ```
 */
export function unwrapArrayNode(self: SchemaNode): ArrayDetails {
	return expectArrayNode(self, "SchemaNode unwrapArrayNode failed!");
}

/**
 * Returns the details of `ArrayNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `ArrayNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type ArrayDetails, OpaqueNode, unwrapArrayNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: ArrayDetails = { item: text, minItems: 1, maxItems: undefined };
 *
 * assertEquals(unwrapArrayNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapArrayNodeOr(
	self: SchemaNode,
	fallback: ArrayDetails,
): ArrayDetails {
	if (isolate(self, "ArrayNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `ArrayNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `ArrayNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type ArrayDetails, OpaqueNode, unwrapArrayNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: ArrayDetails = { item: text, minItems: 1, maxItems: undefined };
 *
 * assertEquals(unwrapArrayNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapArrayNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => ArrayDetails,
): ArrayDetails {
	if (isolate(self, "ArrayNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `TupleNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `TupleNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectTupleNode, OpaqueNode, TupleNode, unwrapTupleNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = TupleNode({ items: [text, text] });
 * const other = OpaqueNode();
 *
 * assertEquals(expectTupleNode(held, "must be TupleNode"), unwrapTupleNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectTupleNode(other, "must be TupleNode"),
 * 	Panic,
 * 	"must be TupleNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectTupleNode(
	self: SchemaNode,
	message: string,
): TupleDetails {
	assertIsolated(self, "TupleNode", message);

	return union(self);
}

/**
 * Returns the details of `TupleNode`, or panics otherwise. Prefer
 * {@linkcode expectTupleNode}, whose message says why it should be
 * `TupleNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapTupleNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectTupleNode, OpaqueNode, TupleNode, unwrapTupleNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = TupleNode({ items: [text, text] });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapTupleNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapTupleNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapTupleNode(held), expectTupleNode(held, "must be TupleNode"), "it should give the details");
 * ```
 */
export function unwrapTupleNode(self: SchemaNode): TupleDetails {
	return expectTupleNode(self, "SchemaNode unwrapTupleNode failed!");
}

/**
 * Returns the details of `TupleNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `TupleNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type TupleDetails, unwrapTupleNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: TupleDetails = { items: [text, text] };
 *
 * assertEquals(unwrapTupleNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapTupleNodeOr(
	self: SchemaNode,
	fallback: TupleDetails,
): TupleDetails {
	if (isolate(self, "TupleNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `TupleNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `TupleNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type TupleDetails, unwrapTupleNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: TupleDetails = { items: [text, text] };
 *
 * assertEquals(unwrapTupleNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapTupleNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => TupleDetails,
): TupleDetails {
	if (isolate(self, "TupleNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `RecordNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `RecordNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectRecordNode, OpaqueNode, RecordNode, unwrapRecordNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = RecordNode({ key: text, value: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectRecordNode(held, "must be RecordNode"), unwrapRecordNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectRecordNode(other, "must be RecordNode"),
 * 	Panic,
 * 	"must be RecordNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectRecordNode(
	self: SchemaNode,
	message: string,
): RecordDetails {
	assertIsolated(self, "RecordNode", message);

	return union(self);
}

/**
 * Returns the details of `RecordNode`, or panics otherwise. Prefer
 * {@linkcode expectRecordNode}, whose message says why it should be
 * `RecordNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapRecordNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectRecordNode, OpaqueNode, RecordNode, unwrapRecordNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = RecordNode({ key: text, value: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapRecordNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapRecordNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapRecordNode(held), expectRecordNode(held, "must be RecordNode"), "it should give the details");
 * ```
 */
export function unwrapRecordNode(self: SchemaNode): RecordDetails {
	return expectRecordNode(self, "SchemaNode unwrapRecordNode failed!");
}

/**
 * Returns the details of `RecordNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `RecordNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type RecordDetails, unwrapRecordNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: RecordDetails = { key: text, value: text };
 *
 * assertEquals(unwrapRecordNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapRecordNodeOr(
	self: SchemaNode,
	fallback: RecordDetails,
): RecordDetails {
	if (isolate(self, "RecordNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `RecordNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `RecordNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type RecordDetails, unwrapRecordNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: RecordDetails = { key: text, value: text };
 *
 * assertEquals(unwrapRecordNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapRecordNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => RecordDetails,
): RecordDetails {
	if (isolate(self, "RecordNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `UnionNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `UnionNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectUnionNode, OpaqueNode, UnionNode, unwrapUnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = UnionNode({ options: [text, text] });
 * const other = OpaqueNode();
 *
 * assertEquals(expectUnionNode(held, "must be UnionNode"), unwrapUnionNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectUnionNode(other, "must be UnionNode"),
 * 	Panic,
 * 	"must be UnionNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectUnionNode(
	self: SchemaNode,
	message: string,
): UnionDetails {
	assertIsolated(self, "UnionNode", message);

	return union(self);
}

/**
 * Returns the details of `UnionNode`, or panics otherwise. Prefer
 * {@linkcode expectUnionNode}, whose message says why it should be
 * `UnionNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapUnionNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectUnionNode, OpaqueNode, UnionNode, unwrapUnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = UnionNode({ options: [text, text] });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapUnionNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapUnionNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapUnionNode(held), expectUnionNode(held, "must be UnionNode"), "it should give the details");
 * ```
 */
export function unwrapUnionNode(self: SchemaNode): UnionDetails {
	return expectUnionNode(self, "SchemaNode unwrapUnionNode failed!");
}

/**
 * Returns the details of `UnionNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `UnionNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type UnionDetails, unwrapUnionNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: UnionDetails = { options: [text, text] };
 *
 * assertEquals(unwrapUnionNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapUnionNodeOr(
	self: SchemaNode,
	fallback: UnionDetails,
): UnionDetails {
	if (isolate(self, "UnionNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `UnionNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `UnionNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type UnionDetails, unwrapUnionNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: UnionDetails = { options: [text, text] };
 *
 * assertEquals(unwrapUnionNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapUnionNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => UnionDetails,
): UnionDetails {
	if (isolate(self, "UnionNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `DiscriminatedUnionNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `DiscriminatedUnionNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { DiscriminatedUnionNode, expectDiscriminatedUnionNode, OpaqueNode, unwrapDiscriminatedUnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = DiscriminatedUnionNode({ key: "type", options: { text } });
 * const other = OpaqueNode();
 *
 * assertEquals(expectDiscriminatedUnionNode(held, "must be DiscriminatedUnionNode"), unwrapDiscriminatedUnionNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectDiscriminatedUnionNode(other, "must be DiscriminatedUnionNode"),
 * 	Panic,
 * 	"must be DiscriminatedUnionNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectDiscriminatedUnionNode(
	self: SchemaNode,
	message: string,
): DiscriminatedUnionDetails {
	assertIsolated(self, "DiscriminatedUnionNode", message);

	return union(self);
}

/**
 * Returns the details of `DiscriminatedUnionNode`, or panics otherwise. Prefer
 * {@linkcode expectDiscriminatedUnionNode}, whose message says why it should be
 * `DiscriminatedUnionNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapDiscriminatedUnionNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { DiscriminatedUnionNode, expectDiscriminatedUnionNode, OpaqueNode, unwrapDiscriminatedUnionNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = DiscriminatedUnionNode({ key: "type", options: { text } });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapDiscriminatedUnionNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapDiscriminatedUnionNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapDiscriminatedUnionNode(held), expectDiscriminatedUnionNode(held, "must be DiscriminatedUnionNode"), "it should give the details");
 * ```
 */
export function unwrapDiscriminatedUnionNode(
	self: SchemaNode,
): DiscriminatedUnionDetails {
	return expectDiscriminatedUnionNode(
		self,
		"SchemaNode unwrapDiscriminatedUnionNode failed!",
	);
}

/**
 * Returns the details of `DiscriminatedUnionNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `DiscriminatedUnionNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type DiscriminatedUnionDetails, OpaqueNode, unwrapDiscriminatedUnionNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: DiscriminatedUnionDetails = { key: "type", options: { text } };
 *
 * assertEquals(unwrapDiscriminatedUnionNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapDiscriminatedUnionNodeOr(
	self: SchemaNode,
	fallback: DiscriminatedUnionDetails,
): DiscriminatedUnionDetails {
	if (isolate(self, "DiscriminatedUnionNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `DiscriminatedUnionNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `DiscriminatedUnionNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type DiscriminatedUnionDetails, OpaqueNode, unwrapDiscriminatedUnionNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: DiscriminatedUnionDetails = { key: "type", options: { text } };
 *
 * assertEquals(unwrapDiscriminatedUnionNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapDiscriminatedUnionNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => DiscriminatedUnionDetails,
): DiscriminatedUnionDetails {
	if (isolate(self, "DiscriminatedUnionNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `LazyNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `LazyNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectLazyNode, LazyNode, OpaqueNode, unwrapLazyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = LazyNode({ getter: () => text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectLazyNode(held, "must be LazyNode"), unwrapLazyNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectLazyNode(other, "must be LazyNode"),
 * 	Panic,
 * 	"must be LazyNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectLazyNode(self: SchemaNode, message: string): LazyDetails {
	assertIsolated(self, "LazyNode", message);

	return union(self);
}

/**
 * Returns the details of `LazyNode`, or panics otherwise. Prefer
 * {@linkcode expectLazyNode}, whose message says why it should be
 * `LazyNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapLazyNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectLazyNode, LazyNode, OpaqueNode, unwrapLazyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = LazyNode({ getter: () => text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapLazyNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapLazyNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapLazyNode(held), expectLazyNode(held, "must be LazyNode"), "it should give the details");
 * ```
 */
export function unwrapLazyNode(self: SchemaNode): LazyDetails {
	return expectLazyNode(self, "SchemaNode unwrapLazyNode failed!");
}

/**
 * Returns the details of `LazyNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `LazyNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type LazyDetails, OpaqueNode, unwrapLazyNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: LazyDetails = { getter: () => text };
 *
 * assertEquals(unwrapLazyNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapLazyNodeOr(
	self: SchemaNode,
	fallback: LazyDetails,
): LazyDetails {
	if (isolate(self, "LazyNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `LazyNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `LazyNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type LazyDetails, OpaqueNode, unwrapLazyNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: LazyDetails = { getter: () => text };
 *
 * assertEquals(unwrapLazyNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapLazyNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => LazyDetails,
): LazyDetails {
	if (isolate(self, "LazyNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `TransformNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `TransformNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectTransformNode, OpaqueNode, TransformNode, unwrapTransformNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = TransformNode({ step: "map", inner: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectTransformNode(held, "must be TransformNode"), unwrapTransformNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectTransformNode(other, "must be TransformNode"),
 * 	Panic,
 * 	"must be TransformNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectTransformNode(
	self: SchemaNode,
	message: string,
): TransformDetails {
	assertIsolated(self, "TransformNode", message);

	return union(self);
}

/**
 * Returns the details of `TransformNode`, or panics otherwise. Prefer
 * {@linkcode expectTransformNode}, whose message says why it should be
 * `TransformNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapTransformNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectTransformNode, OpaqueNode, TransformNode, unwrapTransformNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = TransformNode({ step: "map", inner: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapTransformNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapTransformNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapTransformNode(held), expectTransformNode(held, "must be TransformNode"), "it should give the details");
 * ```
 */
export function unwrapTransformNode(self: SchemaNode): TransformDetails {
	return expectTransformNode(self, "SchemaNode unwrapTransformNode failed!");
}

/**
 * Returns the details of `TransformNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `TransformNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type TransformDetails, unwrapTransformNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: TransformDetails = { step: "map", inner: text };
 *
 * assertEquals(unwrapTransformNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapTransformNodeOr(
	self: SchemaNode,
	fallback: TransformDetails,
): TransformDetails {
	if (isolate(self, "TransformNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `TransformNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `TransformNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type TransformDetails, unwrapTransformNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: TransformDetails = { step: "map", inner: text };
 *
 * assertEquals(unwrapTransformNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapTransformNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => TransformDetails,
): TransformDetails {
	if (isolate(self, "TransformNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `PipeNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `PipeNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectPipeNode, OpaqueNode, PipeNode, unwrapPipeNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = PipeNode({ inner: text, next: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectPipeNode(held, "must be PipeNode"), unwrapPipeNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectPipeNode(other, "must be PipeNode"),
 * 	Panic,
 * 	"must be PipeNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectPipeNode(self: SchemaNode, message: string): PipeDetails {
	assertIsolated(self, "PipeNode", message);

	return union(self);
}

/**
 * Returns the details of `PipeNode`, or panics otherwise. Prefer
 * {@linkcode expectPipeNode}, whose message says why it should be
 * `PipeNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapPipeNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectPipeNode, OpaqueNode, PipeNode, unwrapPipeNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = PipeNode({ inner: text, next: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapPipeNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapPipeNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapPipeNode(held), expectPipeNode(held, "must be PipeNode"), "it should give the details");
 * ```
 */
export function unwrapPipeNode(self: SchemaNode): PipeDetails {
	return expectPipeNode(self, "SchemaNode unwrapPipeNode failed!");
}

/**
 * Returns the details of `PipeNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `PipeNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type PipeDetails, unwrapPipeNodeOr } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: PipeDetails = { inner: text, next: text };
 *
 * assertEquals(unwrapPipeNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapPipeNodeOr(
	self: SchemaNode,
	fallback: PipeDetails,
): PipeDetails {
	if (isolate(self, "PipeNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `PipeNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `PipeNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, type PipeDetails, unwrapPipeNodeOrElse } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: PipeDetails = { inner: text, next: text };
 *
 * assertEquals(unwrapPipeNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapPipeNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => PipeDetails,
): PipeDetails {
	if (isolate(self, "PipeNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `ReadonlyNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `ReadonlyNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectReadonlyNode, OpaqueNode, ReadonlyNode, unwrapReadonlyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ReadonlyNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertEquals(expectReadonlyNode(held, "must be ReadonlyNode"), unwrapReadonlyNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectReadonlyNode(other, "must be ReadonlyNode"),
 * 	Panic,
 * 	"must be ReadonlyNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectReadonlyNode(
	self: SchemaNode,
	message: string,
): WrapperDetails {
	assertIsolated(self, "ReadonlyNode", message);

	return union(self);
}

/**
 * Returns the details of `ReadonlyNode`, or panics otherwise. Prefer
 * {@linkcode expectReadonlyNode}, whose message says why it should be
 * `ReadonlyNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapReadonlyNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { expectReadonlyNode, OpaqueNode, ReadonlyNode, unwrapReadonlyNode } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const held = ReadonlyNode({ inner: text });
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapReadonlyNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapReadonlyNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapReadonlyNode(held), expectReadonlyNode(held, "must be ReadonlyNode"), "it should give the details");
 * ```
 */
export function unwrapReadonlyNode(self: SchemaNode): WrapperDetails {
	return expectReadonlyNode(self, "SchemaNode unwrapReadonlyNode failed!");
}

/**
 * Returns the details of `ReadonlyNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `ReadonlyNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapReadonlyNodeOr, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapReadonlyNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapReadonlyNodeOr(
	self: SchemaNode,
	fallback: WrapperDetails,
): WrapperDetails {
	if (isolate(self, "ReadonlyNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `ReadonlyNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `ReadonlyNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { OpaqueNode, unwrapReadonlyNodeOrElse, type WrapperDetails } from "@sekhmet/schema/node/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * const other = OpaqueNode();
 * const fallback: WrapperDetails = { inner: text };
 *
 * assertEquals(unwrapReadonlyNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapReadonlyNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => WrapperDetails,
): WrapperDetails {
	if (isolate(self, "ReadonlyNode")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `CustomNode`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `CustomNode`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { CustomNode, CustomNodeDetails, expectCustomNode, nodeKind, OpaqueNode, unwrapCustomNode } from "@sekhmet/schema/node/mini";
 *
 * const held = CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] }));
 * const other = OpaqueNode();
 *
 * assertEquals(expectCustomNode(held, "must be CustomNode"), unwrapCustomNode(held), "both should give the details");
 * assertThrows(
 * 	() => expectCustomNode(other, "must be CustomNode"),
 * 	Panic,
 * 	"must be CustomNode",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectCustomNode(
	self: SchemaNode,
	message: string,
): CustomNodeDetails {
	assertIsolated(self, "CustomNode", message);

	return union(self);
}

/**
 * Returns the details of `CustomNode`, or panics otherwise. Prefer
 * {@linkcode expectCustomNode}, whose message says why it should be
 * `CustomNode`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaNode unwrapCustomNode failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { CustomNode, CustomNodeDetails, expectCustomNode, nodeKind, OpaqueNode, unwrapCustomNode } from "@sekhmet/schema/node/mini";
 *
 * const held = CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] }));
 * const other = OpaqueNode();
 *
 * assertThrows(
 * 	() => unwrapCustomNode(other),
 * 	Panic,
 * 	"SchemaNode unwrapCustomNode failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapCustomNode(held), expectCustomNode(held, "must be CustomNode"), "it should give the details");
 * ```
 */
export function unwrapCustomNode(self: SchemaNode): CustomNodeDetails {
	return expectCustomNode(self, "SchemaNode unwrapCustomNode failed!");
}

/**
 * Returns the details of `CustomNode`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `CustomNode`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNodeDetails, nodeKind, OpaqueNode, unwrapCustomNodeOr } from "@sekhmet/schema/node/mini";
 *
 * const other = OpaqueNode();
 * const fallback: CustomNodeDetails = CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] });
 *
 * assertEquals(unwrapCustomNodeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapCustomNodeOr(
	self: SchemaNode,
	fallback: CustomNodeDetails,
): CustomNodeDetails {
	if (isolate(self, "CustomNode")) return union(self);

	return fallback;
}

/**
 * Returns the details of `CustomNode`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `CustomNode`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNodeDetails, nodeKind, OpaqueNode, unwrapCustomNodeOrElse } from "@sekhmet/schema/node/mini";
 *
 * const other = OpaqueNode();
 * const fallback: CustomNodeDetails = CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] });
 *
 * assertEquals(unwrapCustomNodeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapCustomNodeOrElse(
	self: SchemaNode,
	fallback: (other: SchemaNode) => CustomNodeDetails,
): CustomNodeDetails {
	if (isolate(self, "CustomNode")) return union(self);

	return fallback(self);
}
