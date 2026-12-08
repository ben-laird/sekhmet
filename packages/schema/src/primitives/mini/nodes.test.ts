/**
 * How every primitive records itself as a `Leaf` node in its schema tree,
 * holding its type and the options it was built with, exactly as passed.
 */

import { assertEquals } from "@std/assert";
import type { AnySchema } from "@/src/core/mini/schema.ts";
import {
	type LeafDetails,
	LeafNode,
	type SchemaNode,
} from "@/src/node/mini/core.ts";
import { nodeOf } from "@/src/node/mini/walk.ts";
import {
	bigint,
	boolean,
	date,
	literal,
	never,
	null_,
	number,
	string,
	stringbool,
	symbol,
	undefined_,
	unknown,
} from "./mod.ts";

/** A Leaf node of `details`. */
function leafOf(details: LeafDetails): SchemaNode {
	return LeafNode(details);
}

Deno.test("each primitive records a Leaf node with its options as passed", () => {
	// Given: every primitive, built with options where it takes them
	const minLength = { minLength: 1, trim: true };
	const integer = { int: true, min: 0 };
	const coerced = { coerce: true };
	const positive = { min: 1n };
	const modern = { min: new Date(0) };
	const french = { truthy: ["oui"], falsy: ["non"] };
	const cases: readonly (readonly [AnySchema, LeafDetails])[] = [
		[string(minLength), { type: "string", options: minLength }],
		[number(integer), { type: "number", options: integer }],
		[boolean(coerced), { type: "boolean", options: coerced }],
		[bigint(positive), { type: "bigint", options: positive }],
		[date(modern), { type: "date", options: modern }],
		[stringbool(french), { type: "stringbool", options: french }],
		[literal("admin"), { type: "literal", value: "admin" }],
		[null_(), { type: "null" }],
		[undefined_(), { type: "undefined" }],
		[symbol(), { type: "symbol" }],
		[unknown(), { type: "unknown" }],
		[never(), { type: "never" }],
	];

	for (const [schema, details] of cases) {
		// When: reading the schema's node

		// Then: it is a Leaf of its type, holding the options as passed
		assertEquals(
			nodeOf(schema),
			leafOf(details),
			`a ${details.type} schema should record a Leaf of its type with its options as passed`,
		);
	}
});

Deno.test("a primitive built without options records {} as its options", () => {
	// Given: the primitives that take options, built without them
	const cases: readonly (readonly [AnySchema, LeafDetails])[] = [
		[string(), { type: "string", options: {} }],
		[number(), { type: "number", options: {} }],
		[boolean(), { type: "boolean", options: {} }],
		[bigint(), { type: "bigint", options: {} }],
		[date(), { type: "date", options: {} }],
		[stringbool(), { type: "stringbool", options: {} }],
	];

	for (const [schema, details] of cases) {
		// When: reading the schema's node

		// Then: its options are {}
		assertEquals(
			nodeOf(schema),
			leafOf(details),
			`a ${details.type} schema built without options should record {} as its options`,
		);
	}
});

Deno.test("string keeps its affix options in its Leaf as passed", () => {
	// Given: a string with a prefix and a suffix
	const options = { startsWith: "v", endsWith: ".json" };

	// When: reading its node
	const node = nodeOf(string(options));

	// Then: the Leaf holds the options as passed
	assertEquals(
		node,
		leafOf({ type: "string", options }),
		"a string schema's Leaf should hold its startsWith and endsWith as passed",
	);
});

Deno.test("string keeps a time format's options in its Leaf as passed", () => {
	// Given: a date-time format with its options, and a bare time format
	const spelled = {
		format: { name: "date-time", precision: 3, offset: "allowed" },
	} as const;
	const bare = { format: "time" } as const;

	// When: reading their nodes

	// Then: each Leaf holds its format as passed, object or name
	assertEquals(
		nodeOf(string(spelled)),
		leafOf({ type: "string", options: spelled }),
		"a date-time format given as an object should stay an object in the Leaf",
	);

	assertEquals(
		nodeOf(string(bare)),
		leafOf({ type: "string", options: bare }),
		"a time format given by name should stay a name in the Leaf",
	);
});

Deno.test("string keeps its case option in its Leaf as passed", () => {
	// Given: a string converted to upper case
	const options = { case: "upper" } as const;

	// When: reading its node
	const node = nodeOf(string(options));

	// Then: the Leaf holds the options as passed
	assertEquals(
		node,
		leafOf({ type: "string", options }),
		"a string schema's Leaf should hold its case option as passed",
	);
});
