/**
 * The modifiers `optional`, `nullable` and `lazy`: what each lets through,
 * how it keeps the inner schema's timing and types, how `lazy` builds
 * recursive schemas, and how each views the schema it wraps.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Some } from "@sekhmet/enum/option/mini";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { Panicked, resume } from "@sekhmet/panic/outcome/mini";
import { value, wait } from "@sekhmet/vow/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { entries, type Issues } from "@/src/core/mini/issues.ts";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import type { SchemaIssue } from "@/src/issue/mini/core.ts";
import { array } from "./array.ts";
import { lazy, nullable, optional } from "./modifiers.ts";
import { object } from "./object.ts";

const panics = definePanicRuntime();

/** The error the text schemas below fail with. */
const NOT_TEXT = "not text";

/** A sync schema of strings. */
const text: Schema<unknown, string, typeof NOT_TEXT> = new Schema({
	parse: (input) => {
		return typeof input === "string" ? Ok(input) : Err(NOT_TEXT);
	},
});

/** An async schema of strings. */
const laterText: Schema<unknown, string, typeof NOT_TEXT> = new Schema({
	parse: (input) => {
		return Promise.resolve(
			typeof input === "string" ? Ok(input) : Err(NOT_TEXT),
		);
	},
});

Deno.test("optional passes undefined through and parses anything else", async () => {
	/** A string, which text parses as itself. */
	const WORD = "a";

	// Given: an optional text schema
	const maybe = optional(text);

	// When: parsing undefined, a string and a number

	// Then: undefined and the string pass; the number fails as text would
	assertEquals(
		unwrap(parseSync(maybe, { input: undefined, panics })),
		undefined,
		"optional should pass undefined through without running text",
	);

	assertEquals(
		unwrap(parseSync(maybe, { input: WORD, panics })),
		WORD,
		"optional should parse a string with text",
	);

	assertEquals(
		unwrapErr(resume(await wait(parse(maybe, { input: 1, panics })))),
		NOT_TEXT,
		"optional should fail a number with text's own error",
	);
});

Deno.test("nullable passes null through and parses anything else", async () => {
	/** A string, which text parses as itself. */
	const WORD = "a";

	// Given: a nullable text schema
	const maybe = nullable(text);

	// When: parsing null, a string and undefined

	// Then: null and the string pass; undefined fails as text would
	assertEquals(
		unwrap(parseSync(maybe, { input: null, panics })),
		null,
		"nullable should pass null through without running text",
	);

	assertEquals(
		unwrap(parseSync(maybe, { input: WORD, panics })),
		WORD,
		"nullable should parse a string with text",
	);

	assertEquals(
		unwrapErr(resume(await wait(parse(maybe, { input: undefined, panics })))),
		NOT_TEXT,
		"nullable should fail undefined with text's own error, since only null is let through",
	);
});

Deno.test("optional and nullable keep the inner schema's timing", () => {
	/** A string, which the async text schema parses later. */
	const WORD = "a";

	// Given: optional and nullable async schemas
	const maybe = optional(laterText);
	const orNull = nullable(laterText);

	// When: parsing the empty value and a string

	// Then: the empty value is resolved; anything else runs the async schema
	assertEquals(
		unionKinds(parse(maybe, { input: undefined, panics })),
		"Resolved",
		"optional should settle undefined at once, without waiting on the async schema",
	);

	assertEquals(
		unionKinds(parse(maybe, { input: WORD, panics })),
		"Pending",
		"optional should leave a string pending on the async schema",
	);

	assertEquals(
		unionKinds(parse(orNull, { input: null, panics })),
		"Resolved",
		"nullable should settle null at once, without waiting on the async schema",
	);

	assertEquals(
		unionKinds(parse(orNull, { input: WORD, panics })),
		"Pending",
		"nullable should leave a string pending on the async schema",
	);
});

Deno.test("optional and nullable widen the input and output types", () => {
	// Given: optional and nullable text schemas
	const maybe = optional(
		new Schema({ parse: (input: string) => Ok(input.length) }),
	);
	const orNull = nullable(text);

	// When: reading their types

	// Then: undefined or null joins the input and output, the error is kept
	assertType<IsExact<Input<typeof maybe>, string | undefined>>(true);
	assertType<IsExact<Output<typeof maybe>, number | undefined>>(true);
	assertType<IsExact<Output<typeof orNull>, string | null>>(true);
	assertType<IsExact<ErrorOf<typeof orNull>, typeof NOT_TEXT>>(true);
});

/** A labelled tree, for the recursive schema below. */
interface Tree {
	label: string;
	children: Tree[];
}

/** A recursive schema of {@linkcode Tree}s, built with `lazy`. */
const tree: Schema<
	unknown,
	Tree,
	Issues<typeof NOT_TEXT | SchemaIssue>
> = object({
	shape: {
		label: text,
		children: array({ item: lazy(() => tree) }),
	},
});

Deno.test("lazy builds recursive schemas such as trees", () => {
	// Given: a recursive tree schema
	const input = {
		label: "root",
		children: [{ label: "leaf", children: [] }],
	};

	// When: parsing a two-level tree
	const parsed = unwrap(parseSync(tree, { input, panics }));

	// Then: the whole tree is parsed
	assertEquals(
		parsed,
		input,
		"a two-level tree should parse through the lazy reference to itself",
	);
});

Deno.test("lazy locates issues deep in a recursive schema", async () => {
	// Given: a recursive tree schema
	const input = {
		label: "root",
		children: [{ label: "leaf", children: [{ label: 3, children: [] }] }],
	};

	// When: parsing a tree with a bad label two levels down
	const issues = unwrapErr(resume(await wait(parse(tree, { input, panics }))));

	// Then: the issue's path runs through every level
	assertEquals(
		entries(issues),
		[{ path: ["children", 0, "children", 0, "label"], error: NOT_TEXT }],
		"a bad label two levels down should be reported once, at a path through both levels",
	);
});

Deno.test("lazy panics the parse when its getter throws", () => {
	// Given: a lazy schema whose getter throws, under a recording runtime
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));
	const bug = new Panic({ message: "bug", cause: null });
	const broken = lazy((): Schema<unknown, string, typeof NOT_TEXT> => {
		throw bug;
	});

	// When: parsing it inside an object
	const parsing = parse(object({ shape: { name: broken } }), {
		input: { name: "Ada" },
		panics: recording,
	});

	// Then: the parse settles synchronously as the getter's panic
	assertEquals(
		value(parsing),
		Some(Panicked(bug)),
		"a throwing getter should settle the parse at once as a panic of what it threw",
	);

	assertEquals(
		reported,
		[bug],
		"the runtime should report the getter's panic once",
	);
});

Deno.test("lazy keeps the deferred schema's types", () => {
	// Given: the recursive tree schema

	// When: reading its output type

	// Then: it is the recursive Tree
	assertType<IsExact<Output<typeof tree>, Tree>>(true);
});

Deno.test("optional, nullable and lazy view the schema they wrap, exactly as passed", () => {
	// Given: a mini schema with a view, to wrap
	const named = object({ shape: { name: text } });

	// When: wrapping it each way
	const maybe = optional(named);
	const orNull = nullable(maybe);
	const later = lazy(() => named);

	// Then: each view is the schema passed, typed with its own view, and
	// the mini child stays mini
	assertStrictEquals(
		maybe.inner,
		named,
		"optional's inner should be the very schema it wraps",
	);

	assertStrictEquals(
		orNull.inner.inner.shape.name,
		text,
		"the views should chain down to the object's own field schema",
	);

	assertStrictEquals(
		later.getter(),
		named,
		"lazy's getter should return the very schema it defers",
	);

	assertType<IsExact<typeof maybe.inner, typeof named>>(true);
	assertType<IsExact<typeof orNull.inner, typeof maybe>>(true);
	assertType<IsExact<ReturnType<typeof later.getter>, typeof named>>(true);

	assertEquals(
		Object.getPrototypeOf(maybe.inner),
		Schema.prototype,
		"a wrapped mini schema should stay a mini Schema",
	);

	assertType<
		IsExact<Output<typeof orNull>, { name: string } | undefined | null>
	>(true);
});
