import { Ok, unwrap } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { getStructParams, struct } from "@sekhmet/primordials/struct";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { custom, nodeKind, nodeOf } from "./node.ts";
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

	assertInstanceOf(labelled, Schema);

	assertEquals(unwrap(parseSync(labelled, { input: "x", panics })), "x");

	assertStrictEquals(nodeOf(labelled), node);

	assertStrictEquals(labelled.text, text);

	assertEquals(Object.keys(labelled), ["text"]);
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
	assertEquals(tagged.key, "kind");
	assertType<
		IsExact<View, { readonly key: "kind"; readonly text: typeof text }>
	>(true);
});

Deno.test("viewed rejects reserved keys at the type level", () => {
	// Given: the parse of a schema to view
	const init = { parse: (input: string) => Ok(input) };

	// When: viewing it under each reserved key

	// Then: each is a type error, and a panic too
	// @ts-expect-error `schema` marks a field entry
	assertThrows(() => viewed({ init, view: { schema: text } }), TypeError);

	// @ts-expect-error a view can't shadow a main Schema method
	assertThrows(() => viewed({ init, view: { map: text } }), TypeError);

	// @ts-expect-error a view can't shadow the `with` getter
	assertThrows(() => viewed({ init, view: { with: text } }), TypeError);

	// @ts-expect-error a view has no symbol keys: a schema keeps its params under one
	assertThrows(() => viewed({ init, view: { [struct]: text } }), TypeError);
});

Deno.test("viewed panics on a reserved key smuggled past the types by widening", async (t) => {
	// Given: views widened by assignment, each hiding a reserved key
	const evil = new Schema({ parse: (input: string) => Ok(input.length) });
	const init = { parse: (input: string) => Ok(input) };
	const cases: { name: string; view: { readonly label: string } }[] = [
		{
			name: "the struct symbol, replacing the parser",
			view: { label: "x", [struct]: getStructParams(evil) },
		},
		{ name: "another symbol", view: { label: "x", [Symbol("s")]: 1 } },
		{ name: "a main method", view: { label: "x", map: 1 } },
		{ name: "the with getter", view: { label: "x", with: 1 } },
		{ name: "schema", view: { label: "x", schema: text } },
		{ name: "__proto__", view: JSON.parse('{"label":"x","__proto__":{}}') },
	];

	for (const { name, view } of cases) {
		await t.step(name, () => {
			// When: building a schema with it

			// Then: it panics, rather than replace the params or a member
			assertThrows(() => viewed({ init, view }), TypeError, "viewed:");
		});
	}
});

Deno.test("RESERVED_VIEW_NAMES names every reserved key that is a name", () => {
	// Given: the runtime record of reserved names
	const names = Object.keys(RESERVED_VIEW_NAMES);

	// When: comparing it with the type of reserved keys
	type Names = keyof typeof RESERVED_VIEW_NAMES;

	// Then: its keys are exactly the string reserved keys, and it is frozen
	assertType<IsExact<Names, Exclude<ReservedViewKey, symbol>>>(true);

	assertEquals(names.length, 17);

	assertEquals(Object.isFrozen(RESERVED_VIEW_NAMES), true);

	// @ts-expect-error a view key that isn't reserved is no key of the record
	assertEquals(RESERVED_VIEW_NAMES.shape, undefined);
});
