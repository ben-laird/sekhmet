/** An issue is built from its value and wording, and never changes. */

import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertFalse,
	assertInstanceOf,
} from "@std/assert";
import { Issue, issue } from "./core.ts";

interface Path {
	readonly path: string;
}

/** The hint every NotFound issue gives. */
const NOT_FOUND_HINT = "Create one, or run with the default config.";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<Path> {
	return issue({
		value: { path },
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: NOT_FOUND_HINT,
	});
}

Deno.test("a new issue holds its value and the wording it was given", () => {
	// Given: a NotFound issue
	/** The config path the issue is built with. */
	const PATH = "app.json";

	const notFoundIssue = notFound(PATH);

	// When: it is read
	const { value, code, hint, docs } = getStructParams(notFoundIssue);

	// Then: it holds the path, with only the wording given
	assertEquals(
		value,
		{ path: PATH },
		"a new issue should hold the value it was given",
	);

	assertEquals(
		code,
		"config/NotFound",
		"a new issue should hold the code it was given",
	);

	assertEquals(
		hint,
		NOT_FOUND_HINT,
		"a new issue should hold the hint it was given",
	);

	assertEquals(
		docs,
		undefined,
		"a new issue should have no docs link when given none",
	);
});

Deno.test("issue() builds a Struct holding its value and wording", () => {
	// Given: an issue with every field of wording
	/** The message the issue is given. */
	const MESSAGE = "No config file.";

	/** The docs link the issue is given. */
	const DOCS = "https://example.com/config";

	const subject = issue({
		value: "app.json",
		code: "config/NotFound",
		message: MESSAGE,
		hint: "Create one.",
		docs: DOCS,
	});

	// When: its params are read
	const params = getStructParams(subject);

	// Then: it is an Issue and a Struct, holding the wording
	assertInstanceOf(subject, Issue, "issue() should build an Issue");

	assertInstanceOf(subject, Struct, "an Issue should be a Struct");

	assertEquals(
		params.message,
		MESSAGE,
		"an issue should hold the message it was given",
	);

	assertEquals(
		params.docs,
		DOCS,
		"an issue should hold the docs link it was given",
	);
});

Deno.test("issue() leaves out the optional wording it wasn't given", () => {
	// Given: an issue with no hint or docs
	const subject = issue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: its params are read
	const params = getStructParams(subject);

	// Then: the keys are absent, not set to undefined
	assertFalse("hint" in params, "a hint not given should be absent");

	assertFalse("docs" in params, "a docs link not given should be absent");
});

Deno.test("issue() copies its input, so changing the input later leaves the issue as it was", () => {
	// Given: an input object, and an issue built from it
	/** The message the issue is built with. */
	const MESSAGE = "No config file.";

	const input = {
		value: "app.json",
		code: "config/NotFound",
		message: MESSAGE,
	};
	const subject = issue(input);

	// When: the input is changed afterwards
	input.message = "Something else.";

	// Then: the issue keeps the message it was built with
	assertEquals(
		getStructParams(subject).message,
		MESSAGE,
		"an issue should not share its input object",
	);
});

Deno.test("an issue is covariant: it widens to a wider value, never narrows", () => {
	// Given: an issue whose value is a path
	const subject = notFound("app.json");

	// When: it is widened, and narrowing is written (never run)
	const widened: Issue<unknown> = subject;
	const misuse = (): void => {
		// @ts-expect-error: narrowing T is rejected, so Issue isn't contravariant in T
		const _narrowed: Issue<Path & { readonly line: number }> = subject;
	};

	// Then: the widened view is the same issue, and the narrowing doesn't type-check
	assert(widened === subject, "widening should only change the static type");

	assert(
		typeof misuse === "function",
		"the misuse should only be written, never run",
	);
});
