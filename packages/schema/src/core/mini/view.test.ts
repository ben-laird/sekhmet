/**
 * How `viewed` builds a schema that carries a view: named properties, such
 * as a child schema, readable on the schema itself. It shows the view's
 * types surviving exactly, and every reserved key being refused, at the type
 * level and at runtime.
 */

import { Ok, unwrap } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { getStructParams, struct } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { custom, nodeKind } from "@/src/node/mini/custom.ts";
import { nodeOf } from "@/src/node/mini/walk.ts";
import { type Output, parseSync, Schema } from "./schema.ts";
import {
	RESERVED_VIEW_NAMES,
	type ReservedViewKey,
	type ViewOf,
	viewed,
} from "./view.ts";

const panics = definePanicRuntime();

const text = new Schema({ parse: (input: string) => Ok(input) });
const Labelled = nodeKind<{ readonly label: string }>({ name: "Labelled" });

Deno.test("viewed builds the schema init describes, with the view's own properties", () => {
	// Given: a schema's init, and a view holding its child
	const node = custom({
		kind: Labelled,
		data: { label: "a" },
		children: [text],
	});

	// When: building the viewed schema
	const labelled = viewed({
		init: { run: getStructParams(text).run, node },
		view: { text },
	});

	// Then: it is a Schema parsing as init says, whose view is the child itself
	assertType<IsExact<Output<typeof labelled>, string>>(true);

	assertInstanceOf(labelled, Schema, "a viewed schema should be a Schema");

	assertEquals(
		unwrap(parseSync(labelled, { input: "x", panics })),
		"x",
		"a viewed schema should parse with the run its init gives",
	);

	assertStrictEquals(
		nodeOf(labelled),
		node,
		"a viewed schema's node should be the node its init gives",
	);

	assertStrictEquals(
		labelled.text,
		text,
		"the view's child should be readable on the schema as the same schema",
	);

	assertEquals(
		Object.keys(labelled),
		["text"],
		"a viewed schema's own keys should be exactly the view's keys",
	);
	assertType<IsExact<typeof labelled.text, typeof text>>(true);
});

Deno.test("viewed keeps a view's literal types, and ViewOf reads the view back", () => {
	// Given: a view with a literal key
	const tagged = viewed({
		init: { parse: (input: string) => Ok(input) },
		view: { key: "kind", text },
	});

	// When: reading its view's type
	type View = ViewOf<typeof tagged>;

	// Then: the literal stays, and the view is exactly what was passed
	assertEquals(
		tagged.key,
		"kind",
		"a literal in the view should be readable on the schema unchanged",
	);
	assertType<
		IsExact<View, { readonly key: "kind"; readonly text: typeof text }>
	>(true);
});

Deno.test("viewed rejects reserved keys at the type level", () => {
	// Given: the parse of a schema to view
	const init = { parse: (input: string) => Ok(input) };

	// When: viewing it under each reserved key

	// Then: each is a type error, and a panic too
	assertThrows(
		// @ts-expect-error `schema` marks a field entry
		() => viewed({ init, view: { schema: text } }),
		Panic,
		undefined,
		"a view keyed `schema` should panic, since it marks a field entry",
	);

	assertThrows(
		// @ts-expect-error a view can't shadow a main Schema method
		() => viewed({ init, view: { map: text } }),
		Panic,
		undefined,
		"a view keyed by a main Schema method should panic",
	);

	assertThrows(
		// @ts-expect-error a view can't shadow the `with` getter
		() => viewed({ init, view: { with: text } }),
		Panic,
		undefined,
		"a view keyed `with` should panic, since it would shadow the getter",
	);

	assertThrows(
		// @ts-expect-error a view has no symbol keys: a schema keeps its params under one
		() => viewed({ init, view: { [struct]: text } }),
		Panic,
		undefined,
		"a view keyed by the struct symbol should panic",
	);
});

Deno.test("viewed panics on a reserved key smuggled past the types by widening", async (t) => {
	/** The prefix of the panic message `viewed` throws on a reserved key. */
	const VIEWED_PANIC = "viewed:";

	/** A symbol key that isn't the struct's. */
	const SYMBOL = Symbol("s");

	/** The code of the issue `viewed`'s panic carries. */
	const INVALID_VIEW_KEY = "schema/InvalidViewKey";

	/** That issue's message, which names no runtime value. */
	const INVALID_VIEW_KEY_MESSAGE =
		"A view's key is a symbol or a reserved name.";

	// Given: views widened by assignment, each hiding a reserved key
	const evil = new Schema({ parse: (input: string) => Ok(input.length) });
	const init = { parse: (input: string) => Ok(input) };
	const cases: { name: string; key: PropertyKey; value: unknown }[] = [
		{
			name: "the struct symbol, replacing the parser",
			key: struct,
			value: getStructParams(evil),
		},
		{ name: "another symbol", key: SYMBOL, value: 1 },
		{ name: "a main method", key: "map", value: 1 },
		{ name: "the with getter", key: "with", value: 1 },
		{ name: "schema", key: "schema", value: text },
		{ name: "__proto__", key: "__proto__", value: {} },
	];

	for (const { name, key, value } of cases) {
		const view: { readonly label: string } = Object.defineProperty(
			{ label: "x" },
			key,
			{ value, enumerable: true },
		);

		await t.step(name, () => {
			// When: building a schema with it

			// Then: it panics, rather than replace the params or a member
			const thrown = assertThrows(
				() => viewed({ init, view }),
				Panic,
				VIEWED_PANIC,
				"a reserved key hidden by widening should still panic",
			);

			assertEquals(
				thrown.name,
				`Panic (${INVALID_VIEW_KEY})`,
				"the panic's name should be the issue's code",
			);

			// Then: its cause is an issue holding the key
			const cause = panicIssue.readIssue(thrown.cause);

			assert(cause !== undefined, "the panic's cause should be an issue");

			assertEquals(
				{
					code: panicIssue.code(cause),
					message: panicIssue.message(cause),
					value: panicIssue.value(cause),
				},
				{
					code: INVALID_VIEW_KEY,
					message: INVALID_VIEW_KEY_MESSAGE,
					value: { key },
				},
				"the issue should say the view's key is invalid, holding the key",
			);
		});
	}
});

Deno.test("RESERVED_VIEW_NAMES names every reserved key that is a name", () => {
	/** How many reserved names there are: `schema` and each main Schema member. */
	const RESERVED_NAME_COUNT = 17;

	// Given: the runtime record of reserved names
	const names = Object.keys(RESERVED_VIEW_NAMES);

	// When: comparing it with the type of reserved keys
	type Names = keyof typeof RESERVED_VIEW_NAMES;

	// Then: its keys are exactly the string reserved keys, and it is frozen
	assertType<IsExact<Names, Exclude<ReservedViewKey, symbol>>>(true);

	assertEquals(
		names.length,
		RESERVED_NAME_COUNT,
		"the record should name every reserved name once",
	);

	assertEquals(
		Object.isFrozen(RESERVED_VIEW_NAMES),
		true,
		"the record of reserved names should be frozen",
	);

	assertEquals(
		// @ts-expect-error a view key that isn't reserved is no key of the record
		RESERVED_VIEW_NAMES.shape,
		undefined,
		"a name that isn't reserved should not be in the record",
	);
});
