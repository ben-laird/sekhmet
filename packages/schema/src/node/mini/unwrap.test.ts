/**
 * How a `SchemaNode`'s unwraps get its details out: for its own kind, `expect…`
 * and `unwrap…` give them, and for any other they panic, while
 * `unwrap…Or` and `unwrap…OrElse` fall back.
 */

import { union } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Schema } from "@/src/core/mini/schema.ts";
import {
	ArrayNode,
	CustomNode,
	DiscriminatedUnionNode,
	LazyNode,
	LeafNode,
	NullableNode,
	ObjectNode,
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
	expectArrayNode,
	expectCustomNode,
	expectDiscriminatedUnionNode,
	expectLazyNode,
	expectLeafNode,
	expectNullableNode,
	expectObjectNode,
	expectOptionalNode,
	expectPipeNode,
	expectReadonlyNode,
	expectRecordNode,
	expectTransformNode,
	expectTupleNode,
	expectUnionNode,
	unwrapArrayNode,
	unwrapArrayNodeOr,
	unwrapArrayNodeOrElse,
	unwrapCustomNode,
	unwrapCustomNodeOr,
	unwrapCustomNodeOrElse,
	unwrapDiscriminatedUnionNode,
	unwrapDiscriminatedUnionNodeOr,
	unwrapDiscriminatedUnionNodeOrElse,
	unwrapLazyNode,
	unwrapLazyNodeOr,
	unwrapLazyNodeOrElse,
	unwrapLeafNode,
	unwrapLeafNodeOr,
	unwrapLeafNodeOrElse,
	unwrapNullableNode,
	unwrapNullableNodeOr,
	unwrapNullableNodeOrElse,
	unwrapObjectNode,
	unwrapObjectNodeOr,
	unwrapObjectNodeOrElse,
	unwrapOptionalNode,
	unwrapOptionalNodeOr,
	unwrapOptionalNodeOrElse,
	unwrapPipeNode,
	unwrapPipeNodeOr,
	unwrapPipeNodeOrElse,
	unwrapReadonlyNode,
	unwrapReadonlyNodeOr,
	unwrapReadonlyNodeOrElse,
	unwrapRecordNode,
	unwrapRecordNodeOr,
	unwrapRecordNodeOrElse,
	unwrapTransformNode,
	unwrapTransformNodeOr,
	unwrapTransformNodeOrElse,
	unwrapTupleNode,
	unwrapTupleNodeOr,
	unwrapTupleNodeOrElse,
	unwrapUnionNode,
	unwrapUnionNodeOr,
	unwrapUnionNodeOrElse,
} from "./unwrap.ts";

/** The schema each node is built from. */
const TEXT = new Schema({ parse: (input: unknown) => Ok(String(input)) });

/** A kind of custom node, for the `CustomNode`. */
const MONEY = nodeKind<string>({ name: "money" });

/** The caller's expectation, which a panic should carry. */
const EXPECTATION = "must be this kind";

/** One node of each kind with details, with its unwraps. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaNode;
	readonly expect: (self: SchemaNode, message: string) => unknown;
	readonly unwrap: (self: SchemaNode) => unknown;
	/** Unwraps `self`, falling back to the details of `fallback`, of this kind. */
	readonly unwrapOr: (self: SchemaNode, fallback: SchemaNode) => unknown;
	/** Unwraps `self`, computing the details of `fallback`, of this kind. */
	readonly unwrapOrElse: (self: SchemaNode, fallback: SchemaNode) => unknown;
}[] = [
	{
		kind: "LeafNode",
		value: LeafNode({ type: "string", options: { minLength: 1 } }),
		expect: expectLeafNode,
		unwrap: unwrapLeafNode,
		unwrapOr: (self, fallback) => {
			return unwrapLeafNodeOr(self, unwrapLeafNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapLeafNodeOrElse(self, () => unwrapLeafNode(fallback));
		},
	},
	{
		kind: "OptionalNode",
		value: OptionalNode({ inner: TEXT }),
		expect: expectOptionalNode,
		unwrap: unwrapOptionalNode,
		unwrapOr: (self, fallback) => {
			return unwrapOptionalNodeOr(self, unwrapOptionalNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapOptionalNodeOrElse(self, () => unwrapOptionalNode(fallback));
		},
	},
	{
		kind: "NullableNode",
		value: NullableNode({ inner: TEXT }),
		expect: expectNullableNode,
		unwrap: unwrapNullableNode,
		unwrapOr: (self, fallback) => {
			return unwrapNullableNodeOr(self, unwrapNullableNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapNullableNodeOrElse(self, () => unwrapNullableNode(fallback));
		},
	},
	{
		kind: "ObjectNode",
		value: ObjectNode({ shape: { name: TEXT }, unknownKeys: undefined }),
		expect: expectObjectNode,
		unwrap: unwrapObjectNode,
		unwrapOr: (self, fallback) => {
			return unwrapObjectNodeOr(self, unwrapObjectNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapObjectNodeOrElse(self, () => unwrapObjectNode(fallback));
		},
	},
	{
		kind: "ArrayNode",
		value: ArrayNode({ item: TEXT, minItems: 1, maxItems: undefined }),
		expect: expectArrayNode,
		unwrap: unwrapArrayNode,
		unwrapOr: (self, fallback) => {
			return unwrapArrayNodeOr(self, unwrapArrayNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapArrayNodeOrElse(self, () => unwrapArrayNode(fallback));
		},
	},
	{
		kind: "TupleNode",
		value: TupleNode({ items: [TEXT, TEXT] }),
		expect: expectTupleNode,
		unwrap: unwrapTupleNode,
		unwrapOr: (self, fallback) => {
			return unwrapTupleNodeOr(self, unwrapTupleNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapTupleNodeOrElse(self, () => unwrapTupleNode(fallback));
		},
	},
	{
		kind: "RecordNode",
		value: RecordNode({ key: TEXT, value: TEXT }),
		expect: expectRecordNode,
		unwrap: unwrapRecordNode,
		unwrapOr: (self, fallback) => {
			return unwrapRecordNodeOr(self, unwrapRecordNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapRecordNodeOrElse(self, () => unwrapRecordNode(fallback));
		},
	},
	{
		kind: "UnionNode",
		value: UnionNode({ options: [TEXT, TEXT] }),
		expect: expectUnionNode,
		unwrap: unwrapUnionNode,
		unwrapOr: (self, fallback) => {
			return unwrapUnionNodeOr(self, unwrapUnionNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapUnionNodeOrElse(self, () => unwrapUnionNode(fallback));
		},
	},
	{
		kind: "DiscriminatedUnionNode",
		value: DiscriminatedUnionNode({ key: "type", options: { text: TEXT } }),
		expect: expectDiscriminatedUnionNode,
		unwrap: unwrapDiscriminatedUnionNode,
		unwrapOr: (self, fallback) => {
			return unwrapDiscriminatedUnionNodeOr(
				self,
				unwrapDiscriminatedUnionNode(fallback),
			);
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapDiscriminatedUnionNodeOrElse(self, () =>
				unwrapDiscriminatedUnionNode(fallback),
			);
		},
	},
	{
		kind: "LazyNode",
		value: LazyNode({ getter: () => TEXT }),
		expect: expectLazyNode,
		unwrap: unwrapLazyNode,
		unwrapOr: (self, fallback) => {
			return unwrapLazyNodeOr(self, unwrapLazyNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapLazyNodeOrElse(self, () => unwrapLazyNode(fallback));
		},
	},
	{
		kind: "TransformNode",
		value: TransformNode({ step: "map", inner: TEXT }),
		expect: expectTransformNode,
		unwrap: unwrapTransformNode,
		unwrapOr: (self, fallback) => {
			return unwrapTransformNodeOr(self, unwrapTransformNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapTransformNodeOrElse(self, () =>
				unwrapTransformNode(fallback),
			);
		},
	},
	{
		kind: "PipeNode",
		value: PipeNode({ inner: TEXT, next: TEXT }),
		expect: expectPipeNode,
		unwrap: unwrapPipeNode,
		unwrapOr: (self, fallback) => {
			return unwrapPipeNodeOr(self, unwrapPipeNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapPipeNodeOrElse(self, () => unwrapPipeNode(fallback));
		},
	},
	{
		kind: "ReadonlyNode",
		value: ReadonlyNode({ inner: TEXT }),
		expect: expectReadonlyNode,
		unwrap: unwrapReadonlyNode,
		unwrapOr: (self, fallback) => {
			return unwrapReadonlyNodeOr(self, unwrapReadonlyNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapReadonlyNodeOrElse(self, () => unwrapReadonlyNode(fallback));
		},
	},
	{
		kind: "CustomNode",
		value: CustomNode(
			CustomNodeDetails.of({ kind: MONEY, data: "EUR", children: [] }),
		),
		expect: expectCustomNode,
		unwrap: unwrapCustomNode,
		unwrapOr: (self, fallback) => {
			return unwrapCustomNodeOr(self, unwrapCustomNode(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapCustomNodeOrElse(self, () => unwrapCustomNode(fallback));
		},
	},
];

Deno.test("expect… and unwrap… give their own kind's details", () => {
	// Given: one node of each kind with details

	// When: each is unwrapped as its own kind
	const expected = KINDS.map(({ value, expect }) => expect(value, EXPECTATION));
	const unwrapped = KINDS.map(({ value, unwrap }) => unwrap(value));

	// Then: each gives its details
	const details = KINDS.map(({ value }) => union(value));

	assertEquals(expected, details, "expect… should give its own kind's details");

	assertEquals(
		unwrapped,
		details,
		"unwrap… should give its own kind's details",
	);
});

Deno.test("expect… and unwrap… panic on every other kind", () => {
	// Given: each kind, and a node of another kind
	const pairs = KINDS.map((own, i) => {
		const other = KINDS[(i + 1) % KINDS.length] ?? own;

		return { own, other: other.value };
	});

	// When: each is unwrapped as the wrong kind

	// Then: each panics, expect… with the expectation and unwrap… with its name
	for (const { own, other } of pairs) {
		const thrown = assertThrows(
			() => own.expect(other, EXPECTATION),
			Panic,
			EXPECTATION,
			`expect${own.kind} should panic with the expectation on another kind`,
		);

		assertThrows(
			() => own.unwrap(other),
			Panic,
			`SchemaNode unwrap${own.kind} failed!`,
			`unwrap${own.kind} should panic on another kind`,
		);

		// Then: its cause is enum's issue, naming the kind expected and the one found
		const cause = panicIssue.readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			panicIssue.code(cause),
			"enum/UnexpectedVariant",
			"the issue's code should say the variant was unexpected",
		);

		assertEquals(
			panicIssue.value(cause),
			{ expected: [own.kind], actual: other, cause: union(other) },
			"the issue should hold the kind expected, the value, and its details as the cause",
		);
	}
});

Deno.test("unwrap…Or and unwrap…OrElse give their own kind's details, or fall back", () => {
	// Given: each kind, and a node of another kind
	const pairs = KINDS.map((own, i) => {
		const other = KINDS[(i + 1) % KINDS.length] ?? own;

		return { own, other: other.value };
	});

	// When: each is unwrapped with its own node as the fallback
	const held = pairs.map(({ own }) => [
		own.unwrapOr(own.value, own.value),
		own.unwrapOrElse(own.value, own.value),
	]);
	const fallen = pairs.map(({ own, other }) => [
		own.unwrapOr(other, own.value),
		own.unwrapOrElse(other, own.value),
	]);

	// Then: its own kind gives its details, and another kind the fallback's
	const details = KINDS.map(({ value }) => [union(value), union(value)]);

	assertEquals(held, details, "its own kind should give its details");

	assertEquals(
		fallen,
		details,
		"another kind should give the fallback's details",
	);
});
