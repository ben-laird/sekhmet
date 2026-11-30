/**
 * The {@linkcode SchemaNode} class, a constructor per variant, and the
 * details each variant carries: what a schema is, as data.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini/core";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { Shape, UnknownKeys } from "@/src/composites/mini/object.ts";
import type { AnySchema } from "@/src/core/mini/schema.ts";
import type { BigintSchemaOptions } from "@/src/primitives/mini/bigint.ts";
import type { BooleanSchemaOptions } from "@/src/primitives/mini/boolean.ts";
import type { DateSchemaOptions } from "@/src/primitives/mini/date.ts";
import type { Literal } from "@/src/primitives/mini/literal.ts";
import type { NumberSchemaOptions } from "@/src/primitives/mini/number.ts";
import type { StringSchemaOptions } from "@/src/primitives/mini/string.ts";
import type { StringboolOptions } from "@/src/primitives/mini/stringbool.ts";

/**
 * The details of a `LeafNode`: which built-in leaf schema it is, told apart
 * by `type`, with the options it was built with as they were passed (`{}`
 * when none were).
 *
 * @example
 * ```ts
 * import { type LeafDetails } from "@sekhmet/schema/node/mini";
 *
 * const details: LeafDetails = { type: "string", options: { minLength: 1 } };
 * ```
 */
export type LeafDetails =
	| {
			/** A `string()` schema. */
			readonly type: "string";
			/** Its options, as passed. */
			readonly options: StringSchemaOptions;
	  }
	| {
			/** A `number()` schema. */
			readonly type: "number";
			/** Its options, as passed. */
			readonly options: NumberSchemaOptions;
	  }
	| {
			/** A `boolean()` schema. */
			readonly type: "boolean";
			/** Its options, as passed. */
			readonly options: BooleanSchemaOptions;
	  }
	| {
			/** A `bigint()` schema. */
			readonly type: "bigint";
			/** Its options, as passed. */
			readonly options: BigintSchemaOptions;
	  }
	| {
			/** A `date()` schema. */
			readonly type: "date";
			/** Its options, as passed. */
			readonly options: DateSchemaOptions;
	  }
	| {
			/** A `stringbool()` schema. */
			readonly type: "stringbool";
			/** Its options, as passed. */
			readonly options: StringboolOptions;
	  }
	| {
			/** A `literal(value)` schema. */
			readonly type: "literal";
			/** The one value it accepts. */
			readonly value: Literal;
	  }
	| {
			/** An `enumOf(values)` schema. */
			readonly type: "enum";
			/** The values it accepts, in order. */
			readonly values: readonly Literal[];
	  }
	| {
			/**
			 * A schema without options: `null_()`, `undefined_()`, `symbol()`,
			 * `unknown()` or `never()`.
			 */
			readonly type: "null" | "undefined" | "symbol" | "unknown" | "never";
	  };

/**
 * The details of a node that wraps one schema: `OptionalNode`, `NullableNode` and
 * `ReadonlyNode`.
 *
 * @example
 * ```ts
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { type WrapperDetails } from "@sekhmet/schema/node/mini";
 *
 * const details: WrapperDetails = {
 * 	inner: new Schema({ parse: (input: unknown) => Ok(input) }),
 * };
 * ```
 */
export interface WrapperDetails {
	/** The wrapped schema. */
	readonly inner: AnySchema;
}

/**
 * The details of an `ObjectNode`: `object`'s options, as passed.
 *
 * @example
 * ```ts
 * import { type ObjectDetails } from "@sekhmet/schema/node/mini";
 * import { string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: ObjectDetails = { shape: { name: string() }, unknownKeys: undefined };
 * ```
 */
export interface ObjectDetails {
	/** Each field's schema, or its field entry. */
	readonly shape: Shape;
	/** What to do with undeclared keys; `undefined` when not given (`"strip"`). */
	readonly unknownKeys: UnknownKeys | undefined;
}

/**
 * The details of an `ArrayNode`: `array`'s options, as passed.
 *
 * @example
 * ```ts
 * import { type ArrayDetails } from "@sekhmet/schema/node/mini";
 * import { string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: ArrayDetails = { item: string(), minItems: 1, maxItems: undefined };
 * ```
 */
export interface ArrayDetails {
	/** The schema for each element. */
	readonly item: AnySchema;
	/** The fewest elements allowed; `undefined` when not given. */
	readonly minItems: number | undefined;
	/** The most elements allowed; `undefined` when not given. */
	readonly maxItems: number | undefined;
}

/**
 * The details of a `TupleNode`: each element's schema, in order.
 *
 * @example
 * ```ts
 * import { type TupleDetails } from "@sekhmet/schema/node/mini";
 * import { number, string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: TupleDetails = { items: [string(), number()] };
 * ```
 */
export interface TupleDetails {
	/** Each element's schema, in order. */
	readonly items: readonly AnySchema[];
}

/**
 * The details of a `RecordNode`: `record`'s options.
 *
 * @example
 * ```ts
 * import { type RecordDetails } from "@sekhmet/schema/node/mini";
 * import { number, string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: RecordDetails = { key: string(), value: number() };
 * ```
 */
export interface RecordDetails {
	/** The schema each key is parsed by. */
	readonly key: AnySchema;
	/** The schema each key's value is parsed by. */
	readonly value: AnySchema;
}

/**
 * The details of a `UnionNode`: the schemas tried, in order.
 *
 * @example
 * ```ts
 * import { type UnionDetails } from "@sekhmet/schema/node/mini";
 * import { number, string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: UnionDetails = { options: [string(), number()] };
 * ```
 */
export interface UnionDetails {
	/** The schemas tried, in order (at least one). */
	readonly options: readonly [AnySchema, ...AnySchema[]];
}

/**
 * The details of a `DiscriminatedUnionNode`: `discriminatedUnion`'s
 * declaration.
 *
 * @example
 * ```ts
 * import { object } from "@sekhmet/schema/composites/mini";
 * import { type DiscriminatedUnionDetails } from "@sekhmet/schema/node/mini";
 *
 * const details: DiscriminatedUnionDetails = {
 * 	key: "kind",
 * 	options: { circle: object({ shape: {} }) },
 * };
 * ```
 */
export interface DiscriminatedUnionDetails {
	/** The key holding the discriminant. */
	readonly key: string;
	/** Each discriminant value's schema. */
	readonly options: { readonly [value: string]: AnySchema };
}

/**
 * The details of a `LazyNode`: the function that returns the schema it
 * parses with, called on every parse.
 *
 * @example
 * ```ts
 * import { type LazyDetails } from "@sekhmet/schema/node/mini";
 * import { string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: LazyDetails = { getter: () => string() };
 * ```
 */
export interface LazyDetails {
	/** Returns the schema to parse with. */
	readonly getter: () => AnySchema;
}

/**
 * Which transform built a `TransformNode`: the name of the function (or
 * main method) that made it.
 *
 * @example
 * ```ts
 * import { type TransformStep } from "@sekhmet/schema/node/mini";
 *
 * const step: TransformStep = "map";
 * ```
 */
export type TransformStep =
	| "map"
	| "mapErr"
	| "andThen"
	| "orElse"
	| "filter"
	| "inspect"
	| "inspectErr"
	| "preprocess";

/**
 * The details of a `TransformNode`: which transform, and the schema it
 * transforms. The callback is not recorded: a node describes structure, and
 * a function can't be read.
 *
 * @example
 * ```ts
 * import { type TransformDetails } from "@sekhmet/schema/node/mini";
 * import { string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: TransformDetails = { step: "map", inner: string() };
 * ```
 */
export interface TransformDetails {
	/** Which transform built the node. */
	readonly step: TransformStep;
	/** The transformed schema. */
	readonly inner: AnySchema;
}

/**
 * The details of a `PipeNode`: the schema that parses first, and the one
 * its output goes to.
 *
 * @example
 * ```ts
 * import { type PipeDetails } from "@sekhmet/schema/node/mini";
 * import { number, string } from "@sekhmet/schema/primitives/mini";
 *
 * const details: PipeDetails = { inner: string(), next: number() };
 * ```
 */
export interface PipeDetails {
	/** The schema that parses first. */
	readonly inner: AnySchema;
	/** The schema `inner`'s output is parsed with. */
	readonly next: AnySchema;
}

/**
 * A kind of `CustomNode`, defined with {@linkcode nodeKind}: a value you
 * hold, which tags the nodes you build with {@linkcode custom} and reads
 * their data back with {@linkcode customData}. Kinds are told apart by
 * identity, not by name: two kinds with one name are different kinds. `D`
 * is invariant, so a kind can't be widened (to `NodeKind<unknown>`) to
 * build a node with data of another type.
 *
 * @template D The data each node of this kind carries
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type NodeKind, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * const money: NodeKind<{ currency: string }> = nodeKind({ name: "money" });
 *
 * assertEquals(money.name, "money");
 * // @ts-expect-error kinds are invariant in their data type
 * const loose: NodeKind<unknown> = money;
 * ```
 */
export interface NodeKind<in out D> {
	/** The kind's name, for display. */
	readonly name: string;
	/**
	 * Type-only: never set at runtime. It carries `D`, the data type each
	 * node of this kind carries.
	 */
	readonly dataType?: D;
}

/**
 * The details of a `CustomNode`: the schemas it is built from (`children`)
 * and its kind's `name`, with its kind and data held privately. Build them
 * with {@linkcode custom} (which is `CustomNodeDetails.of`), typed by the
 * kind, and read the data with {@linkcode customData}. The constructor is
 * private and the fields `#private`, so the `SchemaNode` constructor can't
 * be handed forged details.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { children, custom, type CustomNodeDetails, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * const money = nodeKind<string>({ name: "money" });
 *
 * assertEquals(children(custom({ kind: money, data: "EUR" })), []);
 * const fields = { kind: money, data: 42, children: [] };
 * // @ts-expect-error only custom() builds a Custom node's details
 * const forged: CustomNodeDetails = fields;
 * ```
 */
export class CustomNodeDetails {
	readonly #kind: object;
	readonly #data: unknown;
	/** The name of the node's kind. */
	readonly name: string;
	/** The schemas the node is built from. */
	readonly children: readonly AnySchema[];

	private constructor(entry: {
		readonly kind: { readonly name: string };
		readonly data: unknown;
		readonly children: readonly AnySchema[];
	}) {
		this.#kind = entry.kind;
		this.#data = entry.data;
		this.name = entry.kind.name;
		this.children = entry.children;
	}

	/**
	 * A `CustomNode`'s details: its kind, data of the kind's type, and the
	 * schemas it is built from.
	 *
	 * @template D The kind's data type
	 * @param entry The kind, its data, and the node's children
	 * @returns The details
	 */
	static of<D>(entry: {
		readonly kind: NodeKind<D>;
		readonly data: D;
		readonly children: readonly AnySchema[];
	}): CustomNodeDetails {
		return new CustomNodeDetails(entry);
	}

	/**
	 * The data of `details` when its kind is `kind`, typed by the kind;
	 * `None` for another kind.
	 *
	 * @template D The kind's data type
	 * @param options The details, and the kind to read them as
	 * @returns The node's data, when it is of `kind`
	 */
	static dataOf<D>(options: {
		readonly details: CustomNodeDetails;
		readonly kind: NodeKind<D>;
	}): Option<D> {
		const { details, kind } = options;
		if (details.#kind !== kind) return None();

		return Some(dataOfKind<D>(details.#data));
	}
}

/**
 * The data of a `CustomNode` whose kind is a `NodeKind<D>`. Only
 * `CustomNodeDetails.of`, typed by the (invariant) kind, builds a node's
 * details, so identity, which `CustomNodeDetails.dataOf` checked, proves
 * the data is a `D`; the type system can't carry that through the erased
 * node, so this one cast restores it.
 */
function dataOfKind<D>(data: unknown): D {
	return data as D;
}

/**
 * The variants of a {@linkcode SchemaNode}, each carrying its details.
 *
 * @example
 * ```ts
 * import { assertType, type IsExact } from "@std/testing/types";
 * import type { Isolate } from "@sekhmet/enum/core/mini/core";
 * import type { SchemaNodeVariants, WrapperDetails } from "@sekhmet/schema/node/mini";
 *
 * type Optional = Isolate<SchemaNodeVariants, "OptionalNode">;
 * assertType<IsExact<Optional, [kind: "OptionalNode", optionalNodeDetails: WrapperDetails]>>(true);
 * ```
 */
type Variants = Split<{
	/** The node of a schema that records no structure: what `new Schema({ parse })` gets by default. */
	OpaqueNode: [];
	/** The node of a built-in leaf schema, with its options as passed. */
	LeafNode: [leafNodeDetails: LeafDetails];
	/** The node of `optional` of a schema. */
	OptionalNode: [optionalNodeDetails: WrapperDetails];
	/** The node of `nullable` of a schema. */
	NullableNode: [nullableNodeDetails: WrapperDetails];
	/** The node of an `object` schema, with its shape and unknown-key mode. */
	ObjectNode: [objectNodeDetails: ObjectDetails];
	/** The node of an `array` schema, with its item schema and length bounds. */
	ArrayNode: [arrayNodeDetails: ArrayDetails];
	/** The node of a `tuple` schema, with each element's schema. */
	TupleNode: [tupleNodeDetails: TupleDetails];
	/** The node of a `record` schema, with its key and value schemas. */
	RecordNode: [recordNodeDetails: RecordDetails];
	/** The node of a `union` schema, with the schemas it tries. */
	UnionNode: [unionNodeDetails: UnionDetails];
	/** The node of a `discriminatedUnion` schema, with its key and options. */
	DiscriminatedUnionNode: [
		discriminatedUnionNodeDetails: DiscriminatedUnionDetails,
	];
	/** The node of a `lazy` schema, with the getter of the schema it defers to. */
	LazyNode: [lazyNodeDetails: LazyDetails];
	/** The node of a transform of a schema, with the transform's name. */
	TransformNode: [transformNodeDetails: TransformDetails];
	/** The node of a `pipe` of two schemas: the one that parses first, and the next. */
	PipeNode: [pipeNodeDetails: PipeDetails];
	/** The node of `readonly` of a schema. */
	ReadonlyNode: [readonlyNodeDetails: WrapperDetails];
	/** The node of a schema built outside this package, of a kind defined with `nodeKind`. */
	CustomNode: [customNodeDetails: CustomNodeDetails];
}>;

export type { Variants as SchemaNodeVariants };

/**
 * What a schema is, as data: how it was built. Built-in schemas record
 * their own node (a leaf with its options as passed, a composite with its
 * children, a transform with the schema it transforms); a schema built with
 * `new Schema({ parse })` alone is `OpaqueNode`. A node never holds a callback
 * (a transform records its step's name), apart from `LazyNode`'s getter, which
 * is how a recursive schema reaches itself.
 *
 * Variants: `OpaqueNode`, `LeafNode`, `OptionalNode`, `NullableNode`, `ObjectNode`, `ArrayNode`,
 * `TupleNode`, `RecordNode`, `UnionNode`, `DiscriminatedUnionNode`, `LazyNode`, `TransformNode`,
 * `PipeNode`, `ReadonlyNode` and `CustomNode` (see {@linkcode SchemaNodeVariants}).
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unionKinds } from "@sekhmet/enum/core/mini/exit";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { map, Schema } from "@sekhmet/schema/core/mini";
 * import { nodeOf } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(unionKinds(nodeOf(text)), "OpaqueNode");
 * assertEquals(unionKinds(nodeOf(map(text, (s) => s.length))), "TransformNode");
 * ```
 */
export class SchemaNode extends Enum<Variants> {}

/**
 * The node of a schema that records no structure: what `new Schema({ parse })` gets by default.
 *
 * @returns An `OpaqueNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpaqueNode, OpaqueNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isOpaqueNode(OpaqueNode()), true, "OpaqueNode should build its own kind");
 * ```
 */
export function OpaqueNode(): SchemaNode {
	return new SchemaNode("OpaqueNode");
}

/**
 * The node of a built-in leaf schema, with its options as passed.
 *
 * @param leafNodeDetails The node's details
 * @returns A `LeafNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLeafNode, LeafNode } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isLeafNode(LeafNode({ type: "string", options: { minLength: 1 } })), true, "LeafNode should build its own kind");
 * ```
 */
export function LeafNode(leafNodeDetails: LeafDetails): SchemaNode {
	return new SchemaNode("LeafNode", leafNodeDetails);
}

/**
 * The node of `optional` of a schema.
 *
 * @param optionalNodeDetails The node's details
 * @returns A `OptionalNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isOptionalNode, OptionalNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isOptionalNode(OptionalNode({ inner: text })), true, "OptionalNode should build its own kind");
 * ```
 */
export function OptionalNode(optionalNodeDetails: WrapperDetails): SchemaNode {
	return new SchemaNode("OptionalNode", optionalNodeDetails);
}

/**
 * The node of `nullable` of a schema.
 *
 * @param nullableNodeDetails The node's details
 * @returns A `NullableNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isNullableNode, NullableNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isNullableNode(NullableNode({ inner: text })), true, "NullableNode should build its own kind");
 * ```
 */
export function NullableNode(nullableNodeDetails: WrapperDetails): SchemaNode {
	return new SchemaNode("NullableNode", nullableNodeDetails);
}

/**
 * The node of an `object` schema, with its shape and unknown-key mode.
 *
 * @param objectNodeDetails The node's details
 * @returns A `ObjectNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isObjectNode, ObjectNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isObjectNode(ObjectNode({ shape: { name: text }, unknownKeys: undefined })), true, "ObjectNode should build its own kind");
 * ```
 */
export function ObjectNode(objectNodeDetails: ObjectDetails): SchemaNode {
	return new SchemaNode("ObjectNode", objectNodeDetails);
}

/**
 * The node of an `array` schema, with its item schema and length bounds.
 *
 * @param arrayNodeDetails The node's details
 * @returns A `ArrayNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { ArrayNode, isArrayNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isArrayNode(ArrayNode({ item: text, minItems: 1, maxItems: undefined })), true, "ArrayNode should build its own kind");
 * ```
 */
export function ArrayNode(arrayNodeDetails: ArrayDetails): SchemaNode {
	return new SchemaNode("ArrayNode", arrayNodeDetails);
}

/**
 * The node of a `tuple` schema, with each element's schema.
 *
 * @param tupleNodeDetails The node's details
 * @returns A `TupleNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isTupleNode, TupleNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isTupleNode(TupleNode({ items: [text, text] })), true, "TupleNode should build its own kind");
 * ```
 */
export function TupleNode(tupleNodeDetails: TupleDetails): SchemaNode {
	return new SchemaNode("TupleNode", tupleNodeDetails);
}

/**
 * The node of a `record` schema, with its key and value schemas.
 *
 * @param recordNodeDetails The node's details
 * @returns A `RecordNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isRecordNode, RecordNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isRecordNode(RecordNode({ key: text, value: text })), true, "RecordNode should build its own kind");
 * ```
 */
export function RecordNode(recordNodeDetails: RecordDetails): SchemaNode {
	return new SchemaNode("RecordNode", recordNodeDetails);
}

/**
 * The node of a `union` schema, with the schemas it tries.
 *
 * @param unionNodeDetails The node's details
 * @returns A `UnionNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isUnionNode, UnionNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isUnionNode(UnionNode({ options: [text, text] })), true, "UnionNode should build its own kind");
 * ```
 */
export function UnionNode(unionNodeDetails: UnionDetails): SchemaNode {
	return new SchemaNode("UnionNode", unionNodeDetails);
}

/**
 * The node of a `discriminatedUnion` schema, with its key and options.
 *
 * @param discriminatedUnionNodeDetails The node's details
 * @returns A `DiscriminatedUnionNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { DiscriminatedUnionNode, isDiscriminatedUnionNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isDiscriminatedUnionNode(DiscriminatedUnionNode({ key: "type", options: { text } })), true, "DiscriminatedUnionNode should build its own kind");
 * ```
 */
export function DiscriminatedUnionNode(
	discriminatedUnionNodeDetails: DiscriminatedUnionDetails,
): SchemaNode {
	return new SchemaNode(
		"DiscriminatedUnionNode",
		discriminatedUnionNodeDetails,
	);
}

/**
 * The node of a `lazy` schema, with the getter of the schema it defers to.
 *
 * @param lazyNodeDetails The node's details
 * @returns A `LazyNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isLazyNode, LazyNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isLazyNode(LazyNode({ getter: () => text })), true, "LazyNode should build its own kind");
 * ```
 */
export function LazyNode(lazyNodeDetails: LazyDetails): SchemaNode {
	return new SchemaNode("LazyNode", lazyNodeDetails);
}

/**
 * The node of a transform of a schema, with the transform's name.
 *
 * @param transformNodeDetails The node's details
 * @returns A `TransformNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isTransformNode, TransformNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isTransformNode(TransformNode({ step: "map", inner: text })), true, "TransformNode should build its own kind");
 * ```
 */
export function TransformNode(
	transformNodeDetails: TransformDetails,
): SchemaNode {
	return new SchemaNode("TransformNode", transformNodeDetails);
}

/**
 * The node of a `pipe` of two schemas: the one that parses first, and the next.
 *
 * @param pipeNodeDetails The node's details
 * @returns A `PipeNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isPipeNode, PipeNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isPipeNode(PipeNode({ inner: text, next: text })), true, "PipeNode should build its own kind");
 * ```
 */
export function PipeNode(pipeNodeDetails: PipeDetails): SchemaNode {
	return new SchemaNode("PipeNode", pipeNodeDetails);
}

/**
 * The node of `readonly` of a schema.
 *
 * @param readonlyNodeDetails The node's details
 * @returns A `ReadonlyNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { Schema } from "@sekhmet/schema/core/mini";
 * import { isReadonlyNode, ReadonlyNode } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(isReadonlyNode(ReadonlyNode({ inner: text })), true, "ReadonlyNode should build its own kind");
 * ```
 */
export function ReadonlyNode(readonlyNodeDetails: WrapperDetails): SchemaNode {
	return new SchemaNode("ReadonlyNode", readonlyNodeDetails);
}

/**
 * The node of a schema built outside this package, of a kind defined with `nodeKind`.
 *
 * @param customNodeDetails The node's details
 * @returns A `CustomNode`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { CustomNode, CustomNodeDetails, isCustomNode, nodeKind } from "@sekhmet/schema/node/mini";
 *
 * assertEquals(isCustomNode(CustomNode(CustomNodeDetails.of({ kind: nodeKind<string>({ name: "money" }), data: "EUR", children: [] }))), true, "CustomNode should build its own kind");
 * ```
 */
export function CustomNode(customNodeDetails: CustomNodeDetails): SchemaNode {
	return new SchemaNode("CustomNode", customNodeDetails);
}
