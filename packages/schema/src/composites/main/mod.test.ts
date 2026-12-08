/**
 * How the main composites hand out main `Schema`s: `object`, `array` and the
 * modifiers return the method-chaining class, keep the mini functions
 * working on it, and view their children exactly as they were passed.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import * as resultMini from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, Schema } from "@/src/core/main/mod.ts";
import * as coreMini from "@/src/core/mini/mod.ts";
import { UnknownKey } from "@/src/issue/main/mod.ts";
import { string } from "@/src/primitives/main/mod.ts";
import * as primitivesMini from "@/src/primitives/mini/mod.ts";
import { array, object, optional } from "./mod.ts";

const panics = definePanicRuntime();

const text = new Schema({
	parse: (input: unknown) => {
		return typeof input === "string" ? Ok(input) : Err("not text");
	},
});

Deno.test("object returns a main Schema, so core methods chain", async () => {
	/** The key the strict shape doesn't declare. */
	const EXTRA_KEY = "admin";

	// Given: a strict main object schema
	const user = object({ shape: { name: text }, unknownKeys: "strict" });

	// When: parsing an object with an extra key through the chained method
	const outcome = await user
		.parse({ input: { name: "Ada", [EXTRA_KEY]: true }, panics })
		.wait();
	// {}
	const found = outcome.resume().unwrapErr();

	// Then: object returned a main Schema that honours its unknownKeys
	assertInstanceOf(user, Schema, "object should return a main Schema");

	assertEquals(
		entries(found),
		[{ path: [EXTRA_KEY], error: UnknownKey({ key: EXTRA_KEY, input: true }) }],
		"a strict object should report the undeclared key as an UnknownKey issue",
	);
});

Deno.test("composites return main Schemas, so core methods chain", () => {
	// Given: an array of optional text, mapped to its length
	const lengths = array({ item: optional(text) }).map((items) => items.length);

	// When: parsing with the chained method
	const parsed = lengths.parseSync({ input: ["a", undefined], panics });

	// Then: the main Schema's methods ran
	assertInstanceOf(lengths, Schema, "array should return a main Schema");

	assertEquals(
		parsed,
		Ok(2),
		"the mapped array should parse to its length, counting the undefined item",
	);
});

Deno.test("a main object schema parses with the mini functions", () => {
	// Given: a main object schema
	const user = object({ shape: { name: text } });

	// When: parsing it with mini parseSync
	const parsed = coreMini.parseSync(user, {
		input: { name: "Ada", admin: true },
		panics,
	});

	// Then: it is a mini Schema too
	assertEquals(
		parsed,
		resultMini.Ok({ name: "Ada" }),
		"mini parseSync should parse a main object, stripping the undeclared key",
	);
});

Deno.test("main composites view their children as main schemas, and keep mini ones mini", () => {
	// Given: a main child and a mini child
	const mainName = string();
	const miniName = primitivesMini.string();

	// When: building main objects from each
	const user = object({ shape: { name: mainName, tags: mainName.array() } });
	const mixed = object({ shape: { name: miniName } });

	// Then: the object is main and its view holds each child as passed
	assertStrictEquals(
		user.shape.name,
		mainName,
		"the shape view should hold the main child itself",
	);

	assertStrictEquals(
		user.shape.tags.item,
		mainName,
		"a chained array's view should hold its main item itself",
	);

	assertStrictEquals(
		mixed.shape.name,
		miniName,
		"the shape view should hold a mini child itself, not a main copy",
	);
	assertType<IsExact<typeof user.shape.name, typeof mainName>>(true);
	assertType<IsExact<typeof mixed.shape.name, typeof miniName>>(true);

	assertEquals(
		user.shape.name.parseSync({ input: "Ada", panics }),
		Ok("Ada"),
		"a main child read from the view should parse with its own methods",
	);

	assertInstanceOf(user, Schema, "object should return a main Schema");

	assertEquals(
		Object.getPrototypeOf(mixed.shape.name),
		coreMini.Schema.prototype,
		"a mini child read from the view should stay a mini Schema",
	);
});

Deno.test("the modifier methods view their receiver, exactly", () => {
	// Given: a main object with a view
	const user = object({ shape: { name: string() } });

	// When: chaining the modifier methods
	const maybe = user.optional();
	const list = user.nullable().array();

	// Then: each view is the receiver, with its own view
	assertStrictEquals(
		maybe.inner,
		user,
		"optional's view should hold its receiver itself",
	);

	assertStrictEquals(
		list.item.inner,
		user,
		"nullable then array should view the receiver through both wrappers",
	);
	assertType<IsExact<typeof maybe.inner, typeof user>>(true);
	assertType<IsExact<typeof list.item.inner, typeof user>>(true);

	assertEquals(
		maybe.inner.shape.name.parseSync({ input: "a", panics }),
		Ok("a"),
		"the receiver's view should survive the modifier, so its children parse",
	);

	assertInstanceOf(maybe, Schema, "optional should return a main Schema");

	assertInstanceOf(list, Schema, "array should return a main Schema");
});
