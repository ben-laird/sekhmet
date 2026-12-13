/**
 * How an info record's shape, described as data, is checked: `matchesShape`
 * interprets each kind of shape, lets an optional key be absent, follows a
 * tag to its variant, and leaves a throwing getter to its caller's
 * `try`/`catch`.
 */

import { assertEquals, assertThrows } from "@std/assert";
import {
	BOOLEAN,
	type InfoShape,
	matchesShape,
	OPTIONAL_URL,
	STRING,
	UNKNOWN,
} from "@/src/workflow-panic/info-shape.ts";

/** A record with a required string, an optional flag and a URL or undefined. */
const ITEM: InfoShape = {
	kind: "record",
	fields: {
		name: { shape: STRING },
		done: { shape: BOOLEAN, optional: true },
		link: { shape: OPTIONAL_URL },
	},
};

/** A shape tagged by `kind`: a `"circle"` has a radius, a `"dot"` nothing. */
const FIGURE: InfoShape = {
	kind: "tagged",
	tag: "kind",
	variants: {
		circle: { radius: { shape: UNKNOWN } },
		dot: {},
	},
};

/** Whether `value` has `shape`, for brevity in the tables below. */
function matches(shape: InfoShape): (value: unknown) => boolean {
	return (value) => matchesShape({ value, shape });
}

Deno.test("a record shape checks each field's presence and type", () => {
	/** Where a matching item links. */
	const LINK = new URL("https://example.com/");

	// Given: records that match, and records that miss or mistype a field
	const values: unknown[] = [
		{ name: "a", link: undefined },
		{ name: "a", done: true, link: LINK },
		{ name: "a", done: undefined, link: undefined },
		{ name: "a" },
		{ name: 1, link: undefined },
		{ name: "a", link: LINK.href },
		null,
	];

	// When: checking each against the item shape
	const verdicts = values.map(matches(ITEM));

	// Then: an optional key may be absent, but a present field must have its type
	assertEquals(
		verdicts,
		[true, true, false, false, false, false, false],
		"only records with every required field of the right type should match",
	);
});

Deno.test("array, literal and orUndefined shapes check what they hold", () => {
	// Given: an array of items, a literal set and an optional string
	const list = matches({ kind: "array", items: ITEM });
	const mode = matches({ kind: "literal", values: ["on", null] });
	const text = matches({ kind: "orUndefined", shape: STRING });

	// When: checking matching and mismatching values
	const verdicts = [
		list([]),
		list([{ name: "a", link: undefined }]),
		list([{ name: 1 }]),
		list({ length: 0 }),
		mode("on"),
		mode(null),
		mode("off"),
		text(undefined),
		text("a"),
		text(null),
	];

	// Then: each matches only what its shape declares
	assertEquals(
		verdicts,
		[true, true, false, false, true, true, false, true, true, false],
		"each shape should match only the values it declares",
	);
});

Deno.test("a tagged shape checks the fields of the variant its tag names", () => {
	// Given: figures of each kind, an unknown kind, an inherited kind and no tag
	const values: unknown[] = [
		{ kind: "circle", radius: 1 },
		{ kind: "dot" },
		{ kind: "circle" },
		{ kind: "toString" },
		{ radius: 1 },
	];

	// When: checking each against the figure shape
	const verdicts = values.map(matches(FIGURE));

	// Then: only a known tag with its variant's fields matches
	assertEquals(
		verdicts,
		[true, true, false, false, false],
		"a figure should match only with a known kind and that kind's fields",
	);
});

Deno.test("matchesShape lets a throwing getter's error reach its caller", () => {
	// Given: a record whose field is a throwing getter
	const hostile = {
		get name(): never {
			throw new Error("getter ran");
		},
	};

	// When: checking it

	// Then: the getter's error propagates, for the info accessor's try/catch to turn into None
	assertThrows(
		() => matchesShape({ value: hostile, shape: ITEM }),
		Error,
		"getter ran",
		"a throwing getter's error should propagate",
	);
});
