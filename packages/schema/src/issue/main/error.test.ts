/**
 * How `toMainError` converts a schema's error deeply: a mini `SchemaIssue`
 * becomes the main one, in `Issues` and in an `InvalidUnion`'s branches
 * too, and any other error is left as it is; and how the main `Schema`'s
 * `parse` and `parseSync` hand out their issues through it.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { object } from "@/src/composites/main/mod.ts";
import {
	concat,
	entries,
	fromError,
	type Issues,
	prefix,
} from "@/src/core/main/mod.ts";
import * as mini from "@/src/issue/mini/mod.ts";
import { string } from "@/src/primitives/main/mod.ts";
import { type MainError, toMainError } from "./error.ts";
import { SchemaIssue } from "./mod.ts";

/** The input every issue here rejected. */
const INPUT = 42;

/** A check's message, for a `Custom` issue. */
const MESSAGE = "no";

Deno.test("toMainError makes a mini issue main, keeping its variant", () => {
	// Given: a mini issue
	const issue = mini.Custom({ input: INPUT, message: MESSAGE });

	// When: it is converted
	const converted = toMainError(issue);

	// Then: it is the main class, with the same variant and details
	assertInstanceOf(
		converted,
		SchemaIssue,
		"a mini issue should become the main class",
	);

	assertEquals(
		converted.customDetails().unwrap(),
		{ input: INPUT, message: MESSAGE },
		"the main issue should keep its details",
	);
});

Deno.test("toMainError converts every issue in Issues, keeping their paths", () => {
	/** Where the second issue was found. */
	const PATH = ["address", "street"];

	// Given: issues of mini issues at two paths
	const issue = mini.InvalidType({ input: INPUT, expected: "string" });
	const issues = concat([
		fromError<mini.SchemaIssue>(issue),
		prefix({ issues: fromError<mini.SchemaIssue>(issue), path: PATH }),
	]);
	const nested = toMainError(
		mini.InvalidUnion({ input: INPUT, branches: [issues] }),
	);

	// When: the issues and a union of them are converted
	const converted = entries(toMainError(issues));
	const branch = nested.unwrapInvalidUnion().branches[0];

	// Then: every issue, in Issues and in a union's branches, is main
	assertEquals(
		converted.map(({ path }) => path),
		[[], PATH],
		"the paths should be kept",
	);

	assertEquals(
		converted.map(({ error }) => error instanceof SchemaIssue),
		[true, true],
		"every issue in Issues should become main",
	);

	assertInstanceOf(
		branch === undefined ? undefined : entries(branch)[0]?.error,
		SchemaIssue,
		"an issue in a union's branch should become main",
	);
});

Deno.test("toMainError leaves any other error as it is", () => {
	/** An error a user's schema fails with. */
	const ERROR = { code: "odd" };

	// Given: an error that holds no issue

	// When: it is converted
	const converted = toMainError(ERROR);

	// Then: it is the same value
	assertStrictEquals(converted, ERROR, "another error should pass through");
});

Deno.test("MainError spells issues main at any depth, and nothing else", () => {
	// Given: the error types a schema may have

	// When: each is spelled for main

	// Then: issues are main, at any depth, and other errors unchanged
	assertType<IsExact<MainError<mini.SchemaIssue>, SchemaIssue>>(true);
	assertType<IsExact<MainError<Issues<mini.SchemaIssue>>, Issues<SchemaIssue>>>(
		true,
	);
	assertType<
		IsExact<
			MainError<Issues<mini.SchemaIssue | "odd">>,
			Issues<SchemaIssue | "odd">
		>
	>(true);
	assertType<IsExact<MainError<"odd">, "odd">>(true);
});

Deno.test("the main Schema's parse and parseSync hand out main issues", () => {
	// Given: a main object schema, and an input with a bad field
	const panics = definePanicRuntime();
	const user = object({ shape: { name: string({ minLength: 1 }) } });
	const input = { name: "" };

	// When: it is parsed both ways
	const parsed = user
		.parse({ input, panics })
		.poll()
		.expectReady("a sync schema should settle at once")
		.unwrapErr();
	const synced = user.parseSync({ input, panics }).unwrapErr();

	// Then: each issue is main, with its methods
	const [fromParse] = entries(parsed);
	const [fromSync] = entries(synced.unwrapParseError());

	assertInstanceOf(
		fromParse.error,
		SchemaIssue,
		"parse should hand out main issues",
	);

	assertInstanceOf(
		fromSync.error,
		SchemaIssue,
		"parseSync should hand out main issues",
	);

	assertEquals(
		fromParse.error.isTooSmall(),
		true,
		"a main issue should read with its methods",
	);

	assertEquals(
		fromParse.error.tooSmallDetails(),
		fromSync.error.tooSmallDetails(),
		"both ways should report the same details",
	);
});
