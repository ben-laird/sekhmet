/**
 * How a `SchemaNode`'s accessors read its details as an `Option`: each
 * `…Details` accessor is `Some` of the details for its own kind, and `None`
 * for every other.
 */

import { union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { Schema } from "@/src/core/mini/schema.ts";
import {
	arrayNodeDetails,
	customNodeDetails,
	discriminatedUnionNodeDetails,
	lazyNodeDetails,
	leafNodeDetails,
	nullableNodeDetails,
	objectNodeDetails,
	optionalNodeDetails,
	pipeNodeDetails,
	readonlyNodeDetails,
	recordNodeDetails,
	transformNodeDetails,
	tupleNodeDetails,
	unionNodeDetails,
} from "./accessors.ts";
import {
	ArrayNode,
	CustomNode,
	DiscriminatedUnionNode,
	LazyNode,
	LeafNode,
	NullableNode,
	ObjectNode,
	OpaqueNode,
	OptionalNode,
	PipeNode,
	ReadonlyNode,
	RecordNode,
	type SchemaNode,
	TransformNode,
	TupleNode,
	UnionNode,
} from "./core.ts";
import { CustomNodeDetails, nodeKind } from "./mod.ts";

/** The schema each node is built from. */
const TEXT = new Schema({ parse: (input: unknown) => Ok(String(input)) });

/** A kind of custom node, for the `CustomNode`. */
const MONEY = nodeKind<string>({ name: "money" });

/** One node of each kind with details, with its accessor. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaNode;
	readonly details: (self: SchemaNode) => Option<unknown>;
}[] = [
	{
		kind: "LeafNode",
		value: LeafNode({ type: "string", options: { minLength: 1 } }),
		details: leafNodeDetails,
	},
	{
		kind: "OptionalNode",
		value: OptionalNode({ inner: TEXT }),
		details: optionalNodeDetails,
	},
	{
		kind: "NullableNode",
		value: NullableNode({ inner: TEXT }),
		details: nullableNodeDetails,
	},
	{
		kind: "ObjectNode",
		value: ObjectNode({ shape: { name: TEXT }, unknownKeys: undefined }),
		details: objectNodeDetails,
	},
	{
		kind: "ArrayNode",
		value: ArrayNode({ item: TEXT, minItems: 1, maxItems: undefined }),
		details: arrayNodeDetails,
	},
	{
		kind: "TupleNode",
		value: TupleNode({ items: [TEXT, TEXT] }),
		details: tupleNodeDetails,
	},
	{
		kind: "RecordNode",
		value: RecordNode({ key: TEXT, value: TEXT }),
		details: recordNodeDetails,
	},
	{
		kind: "UnionNode",
		value: UnionNode({ options: [TEXT, TEXT] }),
		details: unionNodeDetails,
	},
	{
		kind: "DiscriminatedUnionNode",
		value: DiscriminatedUnionNode({ key: "type", options: { text: TEXT } }),
		details: discriminatedUnionNodeDetails,
	},
	{
		kind: "LazyNode",
		value: LazyNode({ getter: () => TEXT }),
		details: lazyNodeDetails,
	},
	{
		kind: "TransformNode",
		value: TransformNode({ step: "map", inner: TEXT }),
		details: transformNodeDetails,
	},
	{
		kind: "PipeNode",
		value: PipeNode({ inner: TEXT, next: TEXT }),
		details: pipeNodeDetails,
	},
	{
		kind: "ReadonlyNode",
		value: ReadonlyNode({ inner: TEXT }),
		details: readonlyNodeDetails,
	},
	{
		kind: "CustomNode",
		value: CustomNode(
			CustomNodeDetails.of({ kind: MONEY, data: "EUR", children: [] }),
		),
		details: customNodeDetails,
	},
];

Deno.test("each accessor is Some of its own kind's details, and None otherwise", () => {
	// Given: one node of each kind with details, and an OpaqueNode
	const values = [...KINDS.map(({ value }) => value), OpaqueNode()];

	// When: each kind's accessor reads every node
	const read = KINDS.map(({ details }) => values.map(details));

	// Then: each reads its own kind's details, and None for every other
	assertEquals(
		read,
		KINDS.map(({ value: own }) => {
			return values.map((value) => {
				return value === own ? Some(union(own)) : None();
			});
		}),
		"each accessor should read only its own kind's details",
	);
});
