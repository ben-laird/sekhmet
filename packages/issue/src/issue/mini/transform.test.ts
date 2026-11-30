import { isolate, union } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { code, docs, hint, message, unhandled } from "./accessors.ts";
import { type Issue, issue } from "./core.ts";
import { handle } from "./handling.ts";
import { isHandled, isUnhandled } from "./predicates.ts";
import {
	inspectHandled,
	inspectUnhandled,
	toResult,
	wrap,
} from "./transform.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("toResult() is Err with the issue itself while unhandled", () => {
	// Given: an unhandled issue
	const subject = notFound("app.json");

	// When: converting it
	const result = toResult(subject);

	// Then: the Err holds that very issue
	assert(isolate(result, "Err"), "an unhandled issue should convert to Err");

	assertStrictEquals(
		union(result),
		subject,
		"the Err should hold the issue itself",
	);
});

Deno.test("toResult() is Ok with the residue once handled", () => {
	// Given: a handled issue
	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("app.json");
	handle(subject, PORT);

	// When: converting it
	const result = toResult(subject);

	// Then: it is Ok with the residue
	assertEquals(
		result,
		Ok(PORT),
		"a handled issue should convert to Ok with its residue",
	);
});

Deno.test("wrap() makes a new unhandled issue whose value holds the cause", () => {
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

	// Then: the new issue has that wording, holds the cause, and is unhandled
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
	const held = unhandled(wrapped);

	assert(isolate(held, "Some"), "the wrapper should hold a value");

	assertStrictEquals(
		union(held).cause,
		cause,
		"the wrapper's value should hold the wrapped issue as its cause",
	);

	assert(isUnhandled(wrapped), "a new wrapper should be unhandled");
});

Deno.test("wrap() starts unhandled even when its cause is handled, and they stay separate", () => {
	// Given: a handled cause, wrapped
	/** The residue the cause is handled with. */
	const CAUSE_RESIDUE = 1;

	/** The residue the wrapper is handled with. */
	const WRAPPER_RESIDUE = 2;

	const cause = notFound("app.json");
	handle(cause, CAUSE_RESIDUE);
	const wrapped = wrap(cause, { code: "config/LoadFailed", message: "No." });

	// When: the wrapper is handled with another residue
	handle(wrapped, WRAPPER_RESIDUE);

	// Then: each kept its own residue
	assertEquals(
		isHandled(wrapped),
		true,
		"the wrapper should be handled once it is handled itself",
	);

	assertEquals(
		toResult(cause),
		Ok(CAUSE_RESIDUE),
		"the cause should keep its own residue",
	);

	assertEquals(
		toResult(wrapped),
		Ok(WRAPPER_RESIDUE),
		"the wrapper should keep its own residue",
	);
});

Deno.test("inspectUnhandled() sees the value while unhandled and returns the issue", () => {
	// Given: an issue, and a log
	/** The config path the issue starts with. */
	const PATH = "app.json";

	const subject = notFound(PATH);
	const seen: string[] = [];

	// When: it is inspected before and after handling
	const returned = inspectUnhandled(subject, (path) => seen.push(path));
	handle(subject, 8080);
	inspectUnhandled(subject, (path) => seen.push(path));

	// Then: it saw the value once, and returned the issue itself
	assertEquals(
		seen,
		[PATH],
		"inspectUnhandled should see the value only while unhandled",
	);

	assertStrictEquals(
		returned,
		subject,
		"inspectUnhandled should return the issue",
	);
});

Deno.test("inspectHandled() sees the residue once handled and returns the issue", () => {
	// Given: an issue, and a log
	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("app.json");
	const seen: number[] = [];

	// When: it is inspected before and after handling
	inspectHandled(subject, (port) => seen.push(port));
	handle(subject, PORT);
	const returned = inspectHandled(subject, (port) => seen.push(port));

	// Then: it saw the residue once, and returned the issue itself
	assertEquals(
		seen,
		[PORT],
		"inspectHandled should see the residue only once handled",
	);

	assertStrictEquals(
		returned,
		subject,
		"inspectHandled should return the issue",
	);
});
