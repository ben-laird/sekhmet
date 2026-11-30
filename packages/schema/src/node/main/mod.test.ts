/**
 * The main `SchemaNode`: a mini node with its predicates, accessors and
 * unwraps as methods, `fromMini` to view a mini one as main, and `nodeOf`,
 * which hands out the main node of a schema.
 */

import { Ok } from "@sekhmet/enum/result";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Schema } from "@/src/core/main/mod.ts";
import { string } from "@/src/primitives/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { nodeOf, OpaqueNode, SchemaNode } from "./mod.ts";

Deno.test("main SchemaNode is a mini one, and fromMini views a mini one", () => {
	// Given: a mini node, its main view, and a main node
	const miniNode = mini.OpaqueNode();
	const view = SchemaNode.fromMini(miniNode);
	const main = OpaqueNode();

	// When: each is checked against both classes

	// Then: both are main and mini, and a main node views as itself
	assertInstanceOf(
		view,
		SchemaNode,
		"fromMini should view a mini node as main",
	);

	assertInstanceOf(
		main,
		mini.SchemaNode,
		"a main node should also be a mini one",
	);

	assertStrictEquals(
		SchemaNode.fromMini(main),
		main,
		"fromMini should return a main node unchanged",
	);
});

Deno.test("nodeOf hands out a main node, read with its methods", () => {
	/** The minimum length the string schema was built with. */
	const MIN_LENGTH = 1;

	// Given: a string schema and a hand-written one
	const name = string({ minLength: MIN_LENGTH });
	const anything = new Schema({ parse: (input: unknown) => Ok(input) });

	// When: their nodes are read
	const leaf = nodeOf(name);
	const opaque = nodeOf(anything);

	// Then: each is main, and its methods read its kind and details
	assertInstanceOf(leaf, SchemaNode, "nodeOf should hand out a main node");

	assert(
		leaf.isLeafNodeAnd((details) => details.type === "string"),
		"a string schema should record a string LeafNode",
	);

	assertEquals(
		leaf.unwrapLeafNode(),
		{ type: "string", options: { minLength: MIN_LENGTH } },
		"its details should hold the options as passed",
	);

	assertEquals(
		opaque.isOpaqueNode(),
		true,
		"a hand-written schema should record an OpaqueNode",
	);
});
