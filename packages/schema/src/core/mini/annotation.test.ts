/**
 * How annotations attach typed metadata to a schema: `annotate` adds entries
 * under keys made by `annotationKey`, `annotation` reads them back as an
 * `Option`, a later entry for a key wins, lookup sees through `optional`,
 * `nullable` and `readonly`, and main schemas keep their annotations and views.
 */

import { isNone, type Option, unwrap } from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { readonly } from "@/src/algebra/mini/readonly.ts";
import { nullable, optional } from "@/src/composites/mini/modifiers.ts";
import * as main from "@/src/core/main/mod.ts";
import { nodeOf } from "@/src/node/mini/walk.ts";
import {
	type AnnotationKey,
	annotate,
	annotation,
	annotationKey,
	description,
	title,
} from "./annotation.ts";
import { map, type Output, parseSync, Schema } from "./schema.ts";
import { viewed } from "./view.ts";

const panics = definePanicRuntime();

const label = annotationKey<string>({ name: "label" });
const order = annotationKey<number>({ name: "order" });
const text = new Schema({ parse: (input: string) => Ok(input) });

Deno.test("annotate keeps the parser and node and adds the annotations", () => {
	/** An input the text schema passes through unchanged. */
	const INPUT = "Ada";

	/** The label annotated onto the schema. */
	const LABEL = "Name";

	/** The order annotated onto the schema. */
	const ORDER = 1;

	// Given: a schema

	// When: annotating it
	const labelled = annotate(text, [label(LABEL), order(ORDER)]);

	// Then: it parses as before, with the same node, and has the annotations
	assertEquals(
		parseSync(labelled, { input: INPUT, panics }),
		Ok(INPUT),
		"an annotated schema should parse an input as its source does",
	);

	assertStrictEquals(
		getStructParams(labelled).run,
		getStructParams(text).run,
		"annotating should keep the source's parser itself",
	);

	assertStrictEquals(
		nodeOf(labelled),
		nodeOf(text),
		"annotating should keep the source's node itself",
	);

	assertEquals(
		unwrap(annotation({ schema: labelled, key: label })),
		LABEL,
		"the label key should read the label it was annotated with",
	);

	assertEquals(
		unwrap(annotation({ schema: labelled, key: order })),
		ORDER,
		"the order key should read the order it was annotated with",
	);
});

Deno.test("a later annotation for a key wins, across annotate calls too", () => {
	/** The second label in the first annotate call. */
	const SECOND = "Second";

	/** The label of the later annotate call. */
	const THIRD = "Third";

	// Given: a key annotated twice in one call, then again
	const once = annotate(text, [label("First"), label(SECOND)]);
	const twice = annotate(once, [label(THIRD)]);

	// When: reading the key

	// Then: the last entry wins
	assertEquals(
		unwrap(annotation({ schema: once, key: label })),
		SECOND,
		"within one annotate call, the later entry for a key should win",
	);

	assertEquals(
		unwrap(annotation({ schema: twice, key: label })),
		THIRD,
		"a later annotate call should win over an earlier one for the same key",
	);
});

Deno.test("a key without an annotation, or another key's, reads None", () => {
	// Given: a schema annotated with one key
	const labelled = annotate(text, [label("Name")]);

	// Given: another key of the same name
	const otherLabel = annotationKey<string>({ name: "label" });

	// When: reading a missing key and the look-alike

	// Then: both are None: keys are told apart by identity
	assertEquals(
		isNone(annotation({ schema: labelled, key: title })),
		true,
		"a key the schema was never annotated with should read None",
	);

	assertEquals(
		isNone(annotation({ schema: labelled, key: otherLabel })),
		true,
		"a different key of the same name should read None",
	);
});

Deno.test("every other operation starts with no annotations", () => {
	// Given: an annotated schema
	const labelled = annotate(text, [label("Name")]);

	// When: transforming it
	const mapped = map(labelled, (value) => value.length);

	// Then: the transform has none of its own, and lookup doesn't reach in
	assertEquals(
		getStructParams(mapped).annotations,
		[],
		"a mapped schema should start with no annotations of its own",
	);

	assertEquals(
		isNone(annotation({ schema: mapped, key: label })),
		true,
		"lookup should not reach through a map into its inner schema",
	);
});

Deno.test("lookup falls back through optional, nullable and readonly", () => {
	/** The label annotated onto the inner schema. */
	const LABEL = "Name";

	// Given: an annotated schema behind each wrapper, and behind all three
	const labelled = annotate(text, [label(LABEL)]);
	const wrappers = [
		optional(labelled),
		nullable(labelled),
		readonly(labelled),
		readonly(nullable(optional(labelled))),
	];

	for (const schema of wrappers) {
		// When: reading the key through the wrapper

		// Then: the inner schema's annotation is found
		assertEquals(
			unwrap(annotation({ schema, key: label })),
			LABEL,
			"lookup should fall back through the wrapper to the inner annotation",
		);
	}
});

Deno.test("a wrapper's own annotation wins over its inner schema's", () => {
	/** The label annotated onto the optional wrapper. */
	const OUTER = "Outer";

	// Given: an annotated schema, made optional and annotated again
	const inner = annotate(text, [label("Inner")]);
	const outer = annotate(optional(inner), [label(OUTER)]);

	// When: reading the key

	// Then: the wrapper's own annotation is found first
	assertEquals(
		unwrap(annotation({ schema: outer, key: label })),
		OUTER,
		"the wrapper's own annotation should win over its inner schema's",
	);
});

Deno.test("annotations survive a main view and the main method", () => {
	/** The label annotated onto the mini schema. */
	const MINI = "Mini";

	/** The label annotated onto the main schema by method. */
	const MAIN = "Main";

	// Given: a mini annotated schema
	const miniLabelled = annotate(text, [label(MINI)]);

	// Given: a main schema annotated by method
	const mainLabelled = main.Schema.fromMini(text).annotate([label(MAIN)]);

	// When: viewing the mini schema as main, and chaining the main one
	const asMain = main.Schema.fromMini(miniLabelled);
	const chained = mainLabelled.optional();

	// Then: the view keeps its annotations, and lookup sees through optional
	assertEquals(
		unwrap(annotation({ schema: asMain, key: label })),
		MINI,
		"a main view of a mini schema should keep its annotations",
	);

	assertEquals(
		unwrap(annotation({ schema: chained, key: label })),
		MAIN,
		"lookup should see through a main optional to the method's annotation",
	);
});

Deno.test("annotate keeps the view, on a new mini or main Schema", () => {
	/** The label annotated onto the main schema. */
	const MAIN = "Main";

	/** An input the schemas pass through unchanged. */
	const INPUT = "a";

	// Given: a mini and a main schema, each with a view
	const miniViewed = viewed({
		init: { parse: (input: string) => Ok(input) },
		view: { child: text },
	});
	const mainViewed = main.Schema.fromMiniView(miniViewed);

	// When: annotating each, with the function and the method
	const miniLabelled = annotate(miniViewed, [label("Mini")]);
	const mainLabelled = mainViewed.annotate([label(MAIN)]);

	// Then: each keeps the view's type and its output
	assertType<IsExact<typeof miniLabelled.child, typeof text>>(true);
	assertType<IsExact<typeof mainLabelled.child, typeof text>>(true);
	assertType<IsExact<Output<typeof mainLabelled>, string>>(true);

	// Then: each keeps the view's values
	assertStrictEquals(
		miniLabelled.child,
		text,
		"an annotated mini schema should keep its view's child",
	);

	assertStrictEquals(
		mainLabelled.child,
		text,
		"an annotated main schema should keep its view's child",
	);

	// Then: each is a new Schema of its kind
	assertStrictEquals(
		Object.getPrototypeOf(miniLabelled),
		Schema.prototype,
		"annotating a mini schema should give a mini Schema",
	);

	assertStrictEquals(
		Object.getPrototypeOf(mainLabelled),
		main.Schema.prototype,
		"annotating a main schema should give a main Schema",
	);

	// Then: the annotation is on the new schema, and the original is unchanged
	assertEquals(
		unwrap(annotation({ schema: mainLabelled, key: label })),
		MAIN,
		"the annotated main schema should read its annotation",
	);

	assertEquals(
		isNone(annotation({ schema: mainViewed, key: label })),
		true,
		"the original main schema should stay unannotated",
	);

	assertEquals(
		mainLabelled.parseSync({ input: INPUT, panics }).unwrap(),
		INPUT,
		"the annotated main schema should parse as its source does",
	);
});

Deno.test("annotate works on frozen schemas and on subclasses adding only own fields", () => {
	/** The own field of the main subclass. */
	const MAIN_TAG = "t";

	/** The own field of the mini subclass. */
	const MINI_TAG = "m";

	/** The label annotated onto the mini subclass. */
	const MINI = "Mini";

	/** An input the schemas pass through unchanged. */
	const INPUT = "a";

	// Given: a frozen main schema
	const frozen = Object.freeze(main.Schema.fromMini(text));

	// Given: subclasses of mini and main that add only own fields
	class Tagged extends main.Schema<string, string, never> {
		readonly tag: string = MAIN_TAG;
	}
	class MiniTagged extends Schema<string, string, never> {
		readonly tag: string = MINI_TAG;
	}
	const tagged = new Tagged({ parse: (input: string) => Ok(input) });
	const miniTagged = new MiniTagged({ parse: (input: string) => Ok(input) });

	// When: annotating each
	const labelledFrozen = frozen.annotate([label("Frozen")]);
	const labelledTagged = tagged.annotate([label("Tagged")]);
	const labelledMini = annotate(miniTagged, [label(MINI)]);

	// Then: the frozen one gives a new, unfrozen Schema that still parses
	assertEquals(
		labelledFrozen.parseSync({ input: INPUT, panics }).unwrap(),
		INPUT,
		"an annotated frozen schema should parse as its source does",
	);

	assertEquals(
		Object.isFrozen(labelledFrozen),
		false,
		"annotating a frozen schema should give a new, unfrozen one",
	);

	// Then: an own field comes along as the view, with the annotation
	assertEquals(
		labelledTagged.tag,
		MAIN_TAG,
		"a main subclass's own field should come along as the view",
	);

	assertEquals(
		labelledMini.tag,
		MINI_TAG,
		"a mini subclass's own field should come along as the view",
	);

	assertEquals(
		unwrap(annotation({ schema: labelledMini, key: label })),
		MINI,
		"the annotated mini subclass should read its annotation",
	);

	// Then: it is a plain Schema, not the subclass
	assertStrictEquals(
		Object.getPrototypeOf(labelledTagged),
		main.Schema.prototype,
		"annotating a main subclass should give a plain main Schema",
	);

	assertEquals(
		labelledTagged instanceof Tagged,
		false,
		"annotating a main subclass should not give an instance of the subclass",
	);
});

Deno.test("annotate panics on a subclass that adds prototype members", async (t) => {
	/** The text annotate's panic names the problem by. */
	const PROTOTYPE_MEMBERS = "prototype members";

	/** The code of the issue annotate's panic carries. */
	const UNCOPYABLE_SUBCLASS = "schema/UncopyableSubclass";

	/** That issue's message, which names no runtime value. */
	const UNCOPYABLE_SUBCLASS_MESSAGE =
		"annotate can't copy a subclass with prototype members.";

	// Given: subclasses adding a getter, a method, or an override
	class WithGetter extends main.Schema<string, string, never> {
		#count = 1;
		get count(): number {
			return this.#count;
		}
	}
	class WithMethod extends Schema<string, string, never> {
		describe(): string {
			return "text";
		}
	}
	class WithOverride extends main.Schema<string, string, never> {
		override parseSync(
			options: Parameters<main.Schema<string, string, never>["parseSync"]>[0],
		): ReturnType<main.Schema<string, string, never>["parseSync"]> {
			return super.parseSync(options);
		}
	}
	const parse = (input: string) => Ok(input);
	const cases = [
		{
			name: "a getter",
			schema: new WithGetter({ parse }),
			members: ["count"],
		},
		{
			name: "a method",
			schema: new WithMethod({ parse }),
			members: ["describe"],
		},
		{
			name: "an override",
			schema: new WithOverride({ parse }),
			members: ["parseSync"],
		},
	];

	for (const { name, schema, members } of cases) {
		await t.step(name, () => {
			// When: annotating it

			// Then: it panics, since the copy would lack those members
			const thrown = assertThrows(
				() => annotate(schema, [label("x")]),
				Panic,
				PROTOTYPE_MEMBERS,
				"annotating a subclass with prototype members should panic",
			);

			assertEquals(
				thrown.name,
				`Panic (${UNCOPYABLE_SUBCLASS})`,
				"the panic's name should be the issue's code",
			);

			// Then: its cause is an issue holding the keys of the members
			const cause = panicIssue.readIssue(thrown.cause);

			assert(cause !== undefined, "the panic's cause should be an issue");

			assertEquals(
				{
					code: panicIssue.code(cause),
					message: panicIssue.message(cause),
					value: panicIssue.value(cause),
				},
				{
					code: UNCOPYABLE_SUBCLASS,
					message: UNCOPYABLE_SUBCLASS_MESSAGE,
					value: { members },
				},
				"the issue should say the subclass can't be copied, holding its members' keys",
			);
		});
	}
});

Deno.test("annotation is typed by its key, and a key checks its values", () => {
	// Given: a string key and a number key
	const labelled = annotate(text, [label("Name"), order(1)]);

	// When: reading each
	const name = annotation({ schema: labelled, key: label });
	const position = annotation({ schema: labelled, key: order });

	// Then: each Option is typed by its key, and a wrong value doesn't compile
	assertType<IsExact<typeof name, Option<string>>>(true);
	assertType<IsExact<typeof position, Option<number>>>(true);
	// @ts-expect-error a label is a string
	label(1);
});

Deno.test("an annotation can't be forged, nor a key read at another type", () => {
	/** The label annotated onto the schema. */
	const LABEL = "Name";

	// Given: a string key
	const labelled = annotate(text, [label(LABEL)]);

	// When: forging an annotation from an object literal, and narrowing or
	// widening the key

	// Then: each is a type error
	// @ts-expect-error only calling a key builds an annotation
	annotate(text, [{ key: label, value: 42 }]);
	// @ts-expect-error keys are invariant: no narrower type
	const narrow: AnnotationKey<"a"> = label;
	// @ts-expect-error keys are invariant: no wider type
	const wide: AnnotationKey<unknown> = label;

	assertEquals(
		[narrow, wide],
		[label, label],
		"the rejected assignments should still hold the key itself at runtime",
	);

	// Then: the real annotation reads back as is
	assertEquals(
		unwrap(annotation({ schema: labelled, key: label })),
		LABEL,
		"a key's real annotation should read back as it was given",
	);
});

Deno.test("description and title are well-known string keys", () => {
	/** The title annotated onto the schema. */
	const TITLE = "Email";

	/** The description annotated onto the schema. */
	const DESCRIPTION = "Where we write";

	// Given: a schema with a title and a description
	const email = annotate(text, [title(TITLE), description(DESCRIPTION)]);

	// When: reading them

	// Then: each is found, and each key is named for what it holds
	assertEquals(
		unwrap(annotation({ schema: email, key: title })),
		TITLE,
		"the title key should read the schema's title",
	);

	assertEquals(
		unwrap(annotation({ schema: email, key: description })),
		DESCRIPTION,
		"the description key should read the schema's description",
	);

	assertEquals(
		[title.name, description.name],
		["title", "description"],
		"each well-known key should be named for what it holds",
	);
});
