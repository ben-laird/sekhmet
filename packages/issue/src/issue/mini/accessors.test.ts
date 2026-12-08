/** Reading an issue's wording and value. */

import { assertEquals, assertStrictEquals } from "@std/assert";
import { code, docs, hint, message, value } from "./accessors.ts";
import { issue } from "./core.ts";

Deno.test("the wording accessors read what the issue was given", () => {
	// Given: an issue with all its wording
	/** Every field of wording the issue is given. */
	const WORDING = {
		code: "config/NotFound",
		message: "No config file.",
		hint: "Create one.",
		docs: "https://example.com/config",
	} as const;

	const subject = issue({ value: "app.json", ...WORDING });

	// When: each accessor reads it

	// Then: each returns its field
	assertEquals(
		code(subject),
		WORDING.code,
		"code() should read the code the issue was given",
	);

	assertEquals(
		message(subject),
		WORDING.message,
		"message() should read the message the issue was given",
	);

	assertEquals(
		hint(subject),
		WORDING.hint,
		"hint() should read the hint the issue was given",
	);

	assertEquals(
		docs(subject),
		WORDING.docs,
		"docs() should read the docs link the issue was given",
	);
});

Deno.test("hint() and docs() are undefined when not given", () => {
	// Given: an issue with no hint or docs
	const subject = issue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: they are read

	// Then: both are undefined
	assertEquals(
		hint(subject),
		undefined,
		"hint() should be undefined when no hint was given",
	);

	assertEquals(
		docs(subject),
		undefined,
		"docs() should be undefined when no docs link was given",
	);
});

Deno.test("value() returns the very value the issue was given", () => {
	// Given: an issue holding an object
	/** The typed facts the issue holds. */
	const FACTS = { path: "app.json", line: 3 } as const;

	const subject = issue({
		value: FACTS,
		code: "config/Invalid",
		message: "Bad config.",
	});

	// When: its value is read
	const held = value(subject);

	// Then: it is the same object, typed as given
	assertStrictEquals(
		held,
		FACTS,
		"value() should return the value the issue was given",
	);

	assertEquals(held.line, FACTS.line, "value() should keep the value's type");
});
