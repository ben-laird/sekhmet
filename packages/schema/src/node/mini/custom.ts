/**
 * Kinds of `CustomNode` of your own: define one with {@linkcode nodeKind},
 * build its nodes with {@linkcode custom}, and read their data back with
 * {@linkcode customData}.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import { None, type Option } from "@sekhmet/enum/option/mini";
import type { AnySchema } from "@/src/core/mini/schema.ts";
import {
	CustomNode,
	CustomNodeDetails,
	type NodeKind,
	type SchemaNode,
} from "./core.ts";

/**
 * Defines a kind of `CustomNode`, for schemas built outside this package
 * that should still describe themselves: build their nodes with
 * {@linkcode custom}, and read them back with {@linkcode customData}. Hold
 * the kind in a constant; it is told apart from other kinds by identity.
 *
 * @template D The data each node of this kind carries
 * @param options The kind's name, for display
 * @returns The new kind
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { custom, customData, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<{ currency: string }>({ name: "money" });
 * const other = nodeKind<{ currency: string }>({ name: "money" });
 * const node = custom({ kind: money, data: { currency: "EUR" } });
 *
 * assertEquals(isSome(customData({ node, kind: money })), true);
 * assertEquals(isSome(customData({ node, kind: other })), false);
 * ```
 */
export function nodeKind<D>(options: { readonly name: string }): NodeKind<D> {
	return { name: options.name };
}

/**
 * What {@linkcode custom} builds a node from.
 *
 * @template D The data the node carries
 *
 * @example
 * ```ts
 * import { type CustomOptions, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<string>({ name: "money" });
 * const options: CustomOptions<string> = { kind: money, data: "EUR" };
 * ```
 */
export interface CustomOptions<D> {
	/** The node's kind. */
	readonly kind: NodeKind<D>;
	/** The data it carries. */
	readonly data: D;
	/**
	 * The schemas it is built from, which {@linkcode children} returns.
	 *
	 * @default []
	 */
	readonly children?: readonly AnySchema[];
}

/**
 * Builds a `CustomNode` of a kind defined with {@linkcode nodeKind}, for a
 * schema built with `new Schema({ parse, node })`.
 *
 * @template D The data the node carries
 * @param options The node's kind, its data, and the schemas it is built from
 * @returns The node
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Err, Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { custom, customData, nodeKind, nodeOf } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<{ currency: string }>({ name: "money" });
 * const euros = new Schema({
 * 	parse: (input: unknown) => {
 * 		return typeof input === "number" ? Ok(input) : Err("not an amount");
 * 	},
 * 	node: custom({ kind: money, data: { currency: "EUR" } }),
 * });
 *
 * assertEquals(unwrap(customData({ node: nodeOf(euros), kind: money })), {
 * 	currency: "EUR",
 * });
 * ```
 */
export function custom<D>(options: CustomOptions<D>): SchemaNode {
	return CustomNode(
		CustomNodeDetails.of({
			kind: options.kind,
			data: options.data,
			children: options.children ?? [],
		}),
	);
}

/**
 * What {@linkcode customData} reads: the node, and the kind to read it as.
 *
 * @template D The kind's data type
 *
 * @example
 * ```ts
 * import { type CustomDataOptions, OpaqueNode, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<string>({ name: "money" });
 * const options: CustomDataOptions<string> = { node: OpaqueNode(), kind: money };
 * ```
 */
export interface CustomDataOptions<D> {
	/** The node to read. */
	readonly node: SchemaNode;
	/** The kind to read it as. */
	readonly kind: NodeKind<D>;
}

/**
 * The data of a `CustomNode` of `kind`; `None` for a node of another kind
 * or variant.
 *
 * @template D The kind's data type
 * @param options The node, and the kind to read it as
 * @returns The node's data, when it is of `kind`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 * import { custom, customData, nodeKind, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<string>({ name: "money" });
 *
 * assertEquals(unwrap(customData({ node: custom({ kind: money, data: "EUR" }), kind: money })), "EUR");
 * assertEquals(isNone(customData({ node: OpaqueNode(), kind: money })), true);
 * ```
 */
export function customData<D>(options: CustomDataOptions<D>): Option<D> {
	const { node, kind } = options;

	return match(node)<Option<D>>({
		OpaqueNode: () => None(),
		LeafNode: () => None(),
		OptionalNode: () => None(),
		NullableNode: () => None(),
		ObjectNode: () => None(),
		ArrayNode: () => None(),
		TupleNode: () => None(),
		RecordNode: () => None(),
		UnionNode: () => None(),
		DiscriminatedUnionNode: () => None(),
		LazyNode: () => None(),
		TransformNode: () => None(),
		PipeNode: () => None(),
		ReadonlyNode: () => None(),
		CustomNode: (details) => CustomNodeDetails.dataOf({ details, kind }),
	});
}
