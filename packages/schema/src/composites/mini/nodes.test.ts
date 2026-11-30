/**
 * The nodes the composites record: each composite's `SchemaNode` holds its
 * options as passed, and `children` walks the schemas inside it. The last
 * tests cross into main, where a main view keeps the mini node and a main
 * object reads a field's optionality off its node.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import * as mainComposites from "@/src/composites/main/mod.ts";
import * as mainCore from "@/src/core/main/mod.ts";
import { map, Schema } from "@/src/core/mini/schema.ts";
import {
	ArrayNode,
	DiscriminatedUnionNode,
	LazyNode,
	LeafNode,
	NullableNode,
	ObjectNode,
	OptionalNode,
	RecordNode,
	TupleNode,
	UnionNode,
} from "@/src/node/mini/core.ts";
import { children, nodeOf } from "@/src/node/mini/walk.ts";
import { number, string } from "@/src/primitives/mini/mod.ts";
import {
	array,
	discriminatedUnion,
	enumOf,
	lazy,
	nullable,
	object,
	optional,
	record,
	tuple,
	union,
} from "./mod.ts";

const panics = definePanicRuntime();

const text = string();
const count = number();

Deno.test("object records its shape and unknownKeys as passed", () => {
	// Given: a shape with a bare schema and a field entry
	const shape = {
		name: text,
		age: { schema: count, key: "optional" },
	} as const;

	// When: building objects with and without unknownKeys
	const loose = nodeOf(object({ shape }));
	const strict = nodeOf(object({ shape, unknownKeys: "strict" }));

	// Then: each records the shape, and unknownKeys as passed (undefined when
	// absent); its children are the fields' schemas in key order
	assertEquals(
		loose,
		ObjectNode({ shape, unknownKeys: undefined }),
		"an object built without unknownKeys should record it as undefined",
	);

	assertEquals(
		strict,
		ObjectNode({ shape, unknownKeys: "strict" }),
		"an object built strict should record unknownKeys as strict",
	);

	assertEquals(
		children(loose),
		[text, count],
		"an object's children should be its fields' schemas, unwrapped from their entries, in key order",
	);
});

Deno.test("array records its item and bounds, absent bounds undefined", () => {
	/** The fewest items the bounded array accepts. */
	const MIN_ITEMS = 1;

	/** The most items the bounded array accepts. */
	const MAX_ITEMS = 3;

	// Given: arrays with and without bounds

	// When: reading their nodes
	const bounded = nodeOf(
		array({ item: text, minItems: MIN_ITEMS, maxItems: MAX_ITEMS }),
	);
	const plain = nodeOf(array({ item: text }));

	// Then: the bounds are as passed, and always present
	assertEquals(
		bounded,
		ArrayNode({
			item: text,
			minItems: MIN_ITEMS,
			maxItems: MAX_ITEMS,
		}),
		"a bounded array should record its item and both bounds as passed",
	);

	assertEquals(
		plain,
		ArrayNode({
			item: text,
			minItems: undefined,
			maxItems: undefined,
		}),
		"an unbounded array should record both bounds as undefined",
	);

	assertEquals(
		children(plain),
		[text],
		"an array's only child should be its item schema",
	);
});

Deno.test("tuple, record and union record their children in order", () => {
	// Given: a tuple, a record and a union of the same schemas

	// When: reading their nodes
	const pair = nodeOf(tuple([text, count]));
	const scores = nodeOf(record({ key: text, value: count }));
	const either = nodeOf(union([text, count]));

	// Then: each holds its children as passed
	assertEquals(
		pair,
		TupleNode({ items: [text, count] }),
		"a tuple should record its items as passed",
	);

	assertEquals(
		scores,
		RecordNode({ key: text, value: count }),
		"a record should record its key and value schemas",
	);

	assertEquals(
		either,
		UnionNode({ options: [text, count] }),
		"a union should record its options as passed",
	);

	assertEquals(
		children(pair),
		[text, count],
		"a tuple's children should be its items in order",
	);

	assertEquals(
		children(scores),
		[text, count],
		"a record's children should be its key schema, then its value schema",
	);

	assertEquals(
		children(either),
		[text, count],
		"a union's children should be its options in order",
	);
});

Deno.test("discriminatedUnion records its key and options", () => {
	/** The property whose value picks the option. */
	const KEY = "kind";

	// Given: a discriminated union of two objects
	const circle = object({ shape: { radius: count } });
	const square = object({ shape: { side: count } });

	// When: reading its node
	const node = nodeOf(
		discriminatedUnion({ key: KEY, options: { circle, square } }),
	);

	// Then: it holds the key and options, and its children are the options
	assertEquals(
		node,
		DiscriminatedUnionNode({
			key: KEY,
			options: { circle, square },
		}),
		"a discriminated union should record its key and its options by tag",
	);

	assertEquals(
		children(node),
		[circle, square],
		"a discriminated union's children should be its options in order",
	);
});

Deno.test("enumOf records a Leaf of its values", () => {
	/** The literals the enum accepts, of mixed types. */
	const VALUES = ["red", 1] as const;

	// Given: an enum of literals

	// When: reading its node

	// Then: it is an enum Leaf of the values as passed
	assertEquals(
		nodeOf(enumOf(VALUES)),
		LeafNode({ type: "enum", values: VALUES }),
		"an enum should record a Leaf of type enum holding its values as passed",
	);
});

Deno.test("optional and nullable record the schema they wrap", () => {
	// Given: a schema

	// When: making it optional, and nullable
	const maybe = nodeOf(optional(text));
	const orNull = nodeOf(nullable(text));

	// Then: each records a wrapper over the schema itself
	assertEquals(
		maybe,
		OptionalNode({ inner: text }),
		"optional should record an Optional node over the schema it wraps",
	);

	assertEquals(
		orNull,
		NullableNode({ inner: text }),
		"nullable should record a Nullable node over the schema it wraps",
	);

	assertStrictEquals(
		children(maybe)[0],
		text,
		"an optional's child should be the very schema it wraps",
	);
});

Deno.test("lazy records its getter, and has no children to walk", () => {
	// Given: a lazy schema
	const getter = () => text;

	// When: reading its node
	const node = nodeOf(lazy(getter));

	// Then: it holds the getter, which children doesn't call
	assertEquals(
		unionKinds(node),
		"LazyNode",
		"a lazy schema's node should be Lazy",
	);

	assertEquals(
		node,
		LazyNode({ getter }),
		"a lazy node should hold the getter as passed",
	);

	assertEquals(
		children(node),
		[],
		"a lazy node should have no children, so walking it never calls the getter",
	);
});

Deno.test("a main view of a built-in keeps its node", () => {
	// Given: a mini object schema
	const mini = object({ shape: { name: optional(text) } });

	// When: viewing it as a main schema

	// Then: the node is the mini schema's
	assertStrictEquals(
		nodeOf(mainCore.Schema.fromMini(mini)),
		nodeOf(mini),
		"a main view of a mini schema should share the mini schema's node",
	);
});

Deno.test("a missing key reports the inner issue through main optional().nullable()", () => {
	// Given: a main field that is optional, then nullable
	const middle = mainCore.Schema.fromMini(text).optional().nullable();
	const person = mainComposites.object({ shape: { middle } });

	// When: the key is missing, null, or undefined
	const missing = person.parseSync({ input: {}, panics });

	// Then: missing fails as text does for undefined; null and undefined pass
	assertEquals(
		missing.isErr(),
		true,
		"a missing key should fail, as the inner text schema does for undefined, despite the optional wrapper",
	);

	assertEquals(
		person.parseSync({ input: { middle: null }, panics }).unwrap(),
		{ middle: null },
		"a key present as null should pass as null",
	);

	assertEquals(
		person.parseSync({ input: { middle: undefined }, panics }).unwrap(),
		{ middle: undefined },
		"a key present as undefined should pass as undefined",
	);
});

Deno.test("withoutOptional sees through neither a transform nor a hand-written wrapper", () => {
	// Given: an optional schema hidden behind a map, and an opaque schema
	// that accepts undefined
	const hidden = map(optional(text), (value) => value);
	const accepting = new Schema({ parse: (input: unknown) => Ok(input) });
	const person = mainComposites.object({ shape: { hidden, accepting } });

	// When: both keys are missing
	const parsed = person.parseSync({ input: {}, panics });

	// Then: each parses undefined as itself, so both pass
	assertEquals(
		parsed.unwrap(),
		{ hidden: undefined, accepting: undefined },
		"a missing key should be parsed as undefined by a schema whose optional is hidden from the node",
	);
});

Deno.test("an object's children are its schemas, even one with a `schema` property", () => {
	// Given: a schema carrying a `schema` property, which a view can't have
	// but plain JavaScript can still add
	const disguised = Object.assign(string(), { schema: count });

	// When: walking an object node holding it as a bare field
	const node = nodeOf(object({ shape: { value: disguised } }));

	// Then: the field's schema is the schema itself, not its property
	assertStrictEquals(
		children(node)[0],
		disguised,
		"a bare schema with a schema property should be walked as itself, not mistaken for a field entry",
	);
});
