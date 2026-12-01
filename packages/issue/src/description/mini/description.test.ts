/**
 * The descriptive issue (#164): immutable, covariant, always holding its
 * value, and recognized across copies of the package by its mark.
 */

import { Panic } from "@sekhmet/primordials/panic";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { code, value } from "./accessors.ts";
import { Issue, type IssueParams, isIssue, issue } from "./core.ts";
import { render } from "./render.ts";
import { wrap } from "./transform.ts";

interface Path {
	readonly path: string;
}

/** An issue for a missing config. */
function notFound(): Issue<Path> {
	return issue({
		value: { path: "app.json" },
		code: "config/NotFound",
		message: "No config file at `app.json`.",
		hint: "Create one.",
	});
}

/** A stand-in for another copy of this package's `Issue`: no shared class. */
class OtherCopysIssue extends Struct<IssueParams<string>> {}

/** What another copy's `issue` builds: its struct, and the shared mark. */
function otherCopysIssue(): OtherCopysIssue {
	const other = new OtherCopysIssue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});
	Object.defineProperty(other, Symbol.for("@sekhmet/issue@1"), { value: true });

	return other;
}

Deno.test("an issue is covariant in its value, and not contravariant", () => {
	// Given: an issue about a path
	const precise = notFound();

	// When: it is widened, and a wide one is narrowed
	const wide: Issue<unknown> = precise;
	// @ts-expect-error: an Issue<unknown> need not hold a path
	const narrowed: Issue<Path> = wide;

	// Then: both are the same issue, and its value reads at the wide type
	assertEquals(
		[value(wide), narrowed],
		[{ path: "app.json" }, precise],
		"widening should leave the issue as it is",
	);
});

Deno.test("wrap() holds the cause in the value, typed, and render follows it", () => {
	// Given: an issue wrapped as another's cause
	const loadFailed = wrap(notFound(), {
		code: "config/LoadFailed",
		message: "Couldn't load the config.",
	});

	// When: the cause's facts are read through the chain
	const path: string = value(value(loadFailed).cause).path;

	// Then: they are typed, and the rendering lists both
	assertEquals(path, "app.json", "the cause's facts should be readable");

	assertEquals(
		render(loadFailed),
		[
			"config/LoadFailed: Couldn't load the config.",
			"caused by config/NotFound: No config file at `app.json`.",
			"  hint: Create one.",
		].join("\n"),
		"the rendering should follow the cause",
	);
});

Deno.test("an issue carried by a panic is found in the panic's cause", () => {
	// Given: a panic whose cause is an issue
	const panic = new Panic({ message: "unreachable", cause: notFound() });

	// When: whoever catches it asks what its cause is
	const cause: unknown = panic.cause;

	// Then: the guard finds the issue, and it reads
	assert(isIssue(cause), "a panic's issue should be recognized");

	assertEquals(
		code(cause),
		"config/NotFound",
		"the issue should read through the guard",
	);
});

Deno.test("another copy's issue is recognized by its mark, not by instanceof", () => {
	// Given: an issue another copy built
	const other = otherCopysIssue();

	// When: asked by class, and by the guard
	const byClass = other instanceof Issue;
	const byMark = isIssue(other);

	// Then: only the guard knows it, and this copy's functions read it
	assertFalse(byClass, "instanceof should know one copy");

	assert(byMark, "the guard should know every copy");

	assertEquals(
		render(issue({ value: { cause: other }, code: "b", message: "b" })),
		"b: b\ncaused by config/NotFound: No config file.",
		"a chain should be followed into another copy's issue",
	);
});

Deno.test("a struct or a plain object shaped like an issue is not one", () => {
	// Given: a struct with an issue's params, and those params alone
	const params = getStructParams(notFound());
	const unmarked = new Struct(params);

	// When: each is asked
	const answers = [unmarked, params, null, "x"].map(isIssue);

	// Then: none is an issue, since none carries the mark
	assertEquals(
		answers,
		[false, false, false, false],
		"only a marked struct should be an issue",
	);
});
