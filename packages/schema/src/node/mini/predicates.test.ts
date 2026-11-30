/**
 * How the `SchemaNode` predicates tell its variants apart: each `is…` holds for
 * its own kind only, and each `is…And` also needs its predicate to hold.
 * One node of each kind, in a table, is tested against every predicate.
 */

import { Ok } from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import { Schema } from "@/src/core/mini/schema.ts";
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
import {
	isArrayNode,
	isArrayNodeAnd,
	isCustomNode,
	isCustomNodeAnd,
	isDiscriminatedUnionNode,
	isDiscriminatedUnionNodeAnd,
	isLazyNode,
	isLazyNodeAnd,
	isLeafNode,
	isLeafNodeAnd,
	isNullableNode,
	isNullableNodeAnd,
	isObjectNode,
	isObjectNodeAnd,
	isOpaqueNode,
	isOptionalNode,
	isOptionalNodeAnd,
	isPipeNode,
	isPipeNodeAnd,
	isReadonlyNode,
	isReadonlyNodeAnd,
	isRecordNode,
	isRecordNodeAnd,
	isTransformNode,
	isTransformNodeAnd,
	isTupleNode,
	isTupleNodeAnd,
	isUnionNode,
	isUnionNodeAnd,
} from "./predicates.ts";

/** The schema each node is built from. */
const TEXT = new Schema({ parse: (input: unknown) => Ok(String(input)) });

/** A kind of custom node, for the `CustomNode`. */
const MONEY = nodeKind<string>({ name: "money" });

/** One node of each kind, with its predicates. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaNode;
	readonly is: (self: SchemaNode) => boolean;
	readonly isAnd: ((self: SchemaNode, holds: boolean) => boolean) | undefined;
}[] = [
	{
		kind: "OpaqueNode",
		value: OpaqueNode(),
		is: isOpaqueNode,
		isAnd: undefined,
	},
	{
		kind: "LeafNode",
		value: LeafNode({ type: "string", options: { minLength: 1 } }),
		is: isLeafNode,
		isAnd: (self, holds) => {
			return isLeafNodeAnd(self, () => holds);
		},
	},
	{
		kind: "OptionalNode",
		value: OptionalNode({ inner: TEXT }),
		is: isOptionalNode,
		isAnd: (self, holds) => {
			return isOptionalNodeAnd(self, () => holds);
		},
	},
	{
		kind: "NullableNode",
		value: NullableNode({ inner: TEXT }),
		is: isNullableNode,
		isAnd: (self, holds) => {
			return isNullableNodeAnd(self, () => holds);
		},
	},
	{
		kind: "ObjectNode",
		value: ObjectNode({ shape: { name: TEXT }, unknownKeys: undefined }),
		is: isObjectNode,
		isAnd: (self, holds) => {
			return isObjectNodeAnd(self, () => holds);
		},
	},
	{
		kind: "ArrayNode",
		value: ArrayNode({ item: TEXT, minItems: 1, maxItems: undefined }),
		is: isArrayNode,
		isAnd: (self, holds) => {
			return isArrayNodeAnd(self, () => holds);
		},
	},
	{
		kind: "TupleNode",
		value: TupleNode({ items: [TEXT, TEXT] }),
		is: isTupleNode,
		isAnd: (self, holds) => {
			return isTupleNodeAnd(self, () => holds);
		},
	},
	{
		kind: "RecordNode",
		value: RecordNode({ key: TEXT, value: TEXT }),
		is: isRecordNode,
		isAnd: (self, holds) => {
			return isRecordNodeAnd(self, () => holds);
		},
	},
	{
		kind: "UnionNode",
		value: UnionNode({ options: [TEXT, TEXT] }),
		is: isUnionNode,
		isAnd: (self, holds) => {
			return isUnionNodeAnd(self, () => holds);
		},
	},
	{
		kind: "DiscriminatedUnionNode",
		value: DiscriminatedUnionNode({ key: "type", options: { text: TEXT } }),
		is: isDiscriminatedUnionNode,
		isAnd: (self, holds) => {
			return isDiscriminatedUnionNodeAnd(self, () => holds);
		},
	},
	{
		kind: "LazyNode",
		value: LazyNode({ getter: () => TEXT }),
		is: isLazyNode,
		isAnd: (self, holds) => {
			return isLazyNodeAnd(self, () => holds);
		},
	},
	{
		kind: "TransformNode",
		value: TransformNode({ step: "map", inner: TEXT }),
		is: isTransformNode,
		isAnd: (self, holds) => {
			return isTransformNodeAnd(self, () => holds);
		},
	},
	{
		kind: "PipeNode",
		value: PipeNode({ inner: TEXT, next: TEXT }),
		is: isPipeNode,
		isAnd: (self, holds) => {
			return isPipeNodeAnd(self, () => holds);
		},
	},
	{
		kind: "ReadonlyNode",
		value: ReadonlyNode({ inner: TEXT }),
		is: isReadonlyNode,
		isAnd: (self, holds) => {
			return isReadonlyNodeAnd(self, () => holds);
		},
	},
	{
		kind: "CustomNode",
		value: CustomNode(
			CustomNodeDetails.of({ kind: MONEY, data: "EUR", children: [] }),
		),
		is: isCustomNode,
		isAnd: (self, holds) => {
			return isCustomNodeAnd(self, () => holds);
		},
	},
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one node of each kind

	// When: each kind's predicate tests every node
	const holding = KINDS.map(({ is }) => {
		return KINDS.filter(({ value }) => is(value)).map(({ kind }) => kind);
	});

	// Then: each holds for its own kind, and no other
	assertEquals(
		holding,
		KINDS.map(({ kind }) => [kind]),
		"each predicate should hold for its own kind only",
	);
});

Deno.test("each …And predicate holds for its own kind when its predicate does", () => {
	// Given: the kinds with details, and so an …And predicate
	const tested = KINDS.flatMap(({ kind, value, isAnd }) => {
		return isAnd === undefined ? [] : [{ kind, value, isAnd }];
	});

	// When: each …And predicate tests every node, with a predicate that holds and one that fails
	const holding = tested.map(({ isAnd }) => {
		return KINDS.filter(({ value }) => isAnd(value, true)).map(
			({ kind }) => kind,
		);
	});
	const failing = tested.filter(({ value, isAnd }) => isAnd(value, false));

	// Then: each holds for its own kind only, and never when its predicate fails
	assertEquals(
		holding,
		tested.map(({ kind }) => [kind]),
		"each …And predicate should hold for its own kind when its predicate holds",
	);

	assertEquals(
		failing,
		[],
		"no …And predicate should hold when its predicate fails",
	);
});
