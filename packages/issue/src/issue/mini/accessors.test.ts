import { isolate, union, unionKinds } from "@sekhmet/enum/core/mini";
import { None, Some } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import {
	code,
	docs,
	handled,
	hint,
	message,
	state,
	unhandled,
} from "./accessors.ts";
import { type Issue, issue } from "./core.ts";
import { handle } from "./handling.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
		hint: "Create one.",
		docs: "https://example.com/config",
	});
}

Deno.test("the wording accessors read what the issue was given", () => {
	// Given: an issue with all its wording
	/** Every field of wording the issue is given. */
	const WORDING = {
		code: "config/NotFound",
		message: "No config file.",
		hint: "Create one.",
		docs: "https://example.com/config",
	} as const;

	const subject = issue<string, number>({ value: "app.json", ...WORDING });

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
	const subject = issue<string, number>({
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

Deno.test("state() is a snapshot: handling later leaves it as it was", () => {
	// Given: an unhandled issue and its state
	/** The config path the issue starts with. */
	const PATH = "app.json";

	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound(PATH);
	const before = state(subject);

	// When: the issue is handled
	handle(subject, PORT);
	const after = state(subject);

	// Then: the old snapshot is still Unhandled, and the new one Handled
	assert(
		isolate(before, "Unhandled"),
		"the snapshot taken before handling should stay Unhandled",
	);

	assertEquals(
		union(before),
		PATH,
		"the earlier snapshot should still hold the path",
	);

	assertEquals(
		unionKinds(after),
		"Handled",
		"a snapshot taken after handling should be Handled",
	);

	assertEquals(
		union(after),
		PORT,
		"the later snapshot should hold the residue",
	);
});

Deno.test("unhandled() is Some while unhandled, then None", () => {
	// Given: an unhandled issue
	/** The config path the issue starts with. */
	const PATH = "app.json";

	const subject = notFound(PATH);

	// When: its value is read before and after handling
	const before = unhandled(subject);
	handle(subject, 8080);
	const after = unhandled(subject);

	// Then: handling dropped the value
	assertEquals(
		before,
		Some(PATH),
		"an unhandled issue should read its value as Some",
	);

	assertEquals(after, None(), "handling should drop the issue's value");
});

Deno.test("handled() is None while unhandled, then Some", () => {
	// Given: an unhandled issue
	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("app.json");

	// When: its residue is read before and after handling
	const before = handled(subject);
	handle(subject, PORT);
	const after = handled(subject);

	// Then: handling gave it the residue
	assertEquals(before, None(), "an unhandled issue should have no residue");

	assertEquals(after, Some(PORT), "handling should give the issue its residue");
});
