/** `wrap` makes an issue the cause of a new one. */

import { assertEquals, assertStrictEquals } from "@std/assert";
import { code, docs, hint, message, value } from "./accessors.ts";
import { type Issue, issue } from "./core.ts";
import { wrap } from "./transform.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string> {
	return issue({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("wrap() makes a new issue whose value holds the cause", () => {
	// Given: an issue
	/** The wording the wrapper is given. */
	const WORDING = {
		code: "config/LoadFailed",
		message: "Couldn't load the config.",
		hint: "Check the path.",
		docs: "https://example.com/load",
	} as const;

	const cause = notFound("app.json");

	// When: it is wrapped with new wording
	const wrapped = wrap(cause, WORDING);

	// Then: the new issue has that wording, and holds the cause
	assertEquals(
		code(wrapped),
		WORDING.code,
		"the wrapper should have the code it was given",
	);

	assertEquals(
		message(wrapped),
		WORDING.message,
		"the wrapper should have the message it was given",
	);

	assertEquals(
		hint(wrapped),
		WORDING.hint,
		"the wrapper should have the hint it was given",
	);

	assertEquals(
		docs(wrapped),
		WORDING.docs,
		"the wrapper should have the docs link it was given",
	);

	assertStrictEquals(
		value(wrapped).cause,
		cause,
		"the wrapper's value should hold the wrapped issue as its cause",
	);
});

Deno.test("wrap() leaves its cause as it was", () => {
	// Given: an issue
	/** The config path the cause holds. */
	const PATH = "app.json";

	const cause = notFound(PATH);

	// When: it is wrapped
	wrap(cause, { code: "config/LoadFailed", message: "No." });

	// Then: the cause keeps its own code and value
	assertEquals(code(cause), "config/NotFound", "the cause keeps its code");

	assertEquals(value(cause), PATH, "the cause keeps its value");
});
