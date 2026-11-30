import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { handle } from "./handling.ts";
import { isUnhandled } from "./predicates.ts";
import {
	expectHandled,
	expectUnhandled,
	handledOr,
	handledOrElse,
	unhandledOr,
	unhandledOrElse,
	unwrapHandled,
	unwrapUnhandled,
} from "./unwrap.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("expectHandled() and unwrapHandled() return a handled issue's residue", () => {
	// Given: a handled issue
	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("dev.json");
	handle(subject, PORT);

	// When: unwrapping it

	// Then: both give the residue
	assertEquals(
		expectHandled(subject, "must be loaded"),
		PORT,
		"expectHandled should give a handled issue's residue",
	);

	assertEquals(
		unwrapHandled(subject),
		PORT,
		"unwrapHandled should give a handled issue's residue",
	);
});

Deno.test("expectHandled() panics with its message while unhandled, with the issue as cause", () => {
	// Given: an unhandled issue
	/** The message expectHandled panics with. */
	const EXPECTATION = "must be loaded";

	const subject = notFound("dev.json");

	// When: expecting a residue
	const thrown = assertThrows(
		() => expectHandled(subject, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectHandled should panic with its message while unhandled",
	);

	// Then: the panic carries the issue, which stays unhandled
	assertStrictEquals(
		thrown.cause,
		subject,
		"the panic should carry the issue as its cause",
	);

	assertEquals(
		isUnhandled(subject),
		true,
		"the issue should stay unhandled after the panic",
	);
});

Deno.test("unwrapHandled() panics with a fixed message while unhandled", () => {
	// Given: an unhandled issue
	const subject = notFound("dev.json");

	// When: unwrapping it

	// Then: it panics
	assertThrows(
		() => unwrapHandled(subject),
		Panic,
		"Issue unwrap failed!",
		"unwrapHandled should panic with its fixed message while unhandled",
	);
});

Deno.test("handledOr() falls back while unhandled, without handling the issue", () => {
	// Given: an unhandled issue
	/** The port to fall back to. */
	const FALLBACK_PORT = 80;

	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("dev.json");

	// When: reading with a fallback, before and after handling
	const before = handledOr(subject, FALLBACK_PORT);
	const stillUnhandled = isUnhandled(subject);
	handle(subject, PORT);
	const after = handledOr(subject, FALLBACK_PORT);

	// Then: the fallback stood in only while unhandled, and handled nothing
	assertEquals(
		before,
		FALLBACK_PORT,
		"handledOr should give the fallback while unhandled",
	);

	assertEquals(
		stillUnhandled,
		true,
		"reading a fallback should not handle the issue",
	);

	assertEquals(after, PORT, "handledOr should give the residue once handled");
});

Deno.test("handledOrElse() computes from the value while unhandled", () => {
	// Given: an unhandled issue, and a fallback that counts its calls
	/** The config path the issue starts with, which the fallback maps to {@linkcode DEV_PORT}. */
	const PATH = "dev.json";

	/** The port the fallback computes for {@linkcode PATH}. */
	const DEV_PORT = 3000;

	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound(PATH);
	let calls = 0;
	const byPath = (path: string): number => {
		calls += 1;
		return path === PATH ? DEV_PORT : 80;
	};

	// When: reading with it, before and after handling
	const before = handledOrElse(subject, byPath);
	handle(subject, PORT);
	const after = handledOrElse(subject, byPath);

	// Then: it ran once, on the value, and not once handled
	assertEquals(
		[before, after],
		[DEV_PORT, PORT],
		"handledOrElse should compute from the value, then give the residue",
	);

	assertEquals(calls, 1, "the fallback should run once, while unhandled only");
});

Deno.test("expectUnhandled() and unwrapUnhandled() return an unhandled issue's value", () => {
	// Given: an unhandled issue
	/** The config path the issue starts with. */
	const PATH = "dev.json";

	const subject = notFound(PATH);

	// When: unwrapping its value

	// Then: both give the value, and the issue stays unhandled
	assertEquals(
		expectUnhandled(subject, "still missing"),
		PATH,
		"expectUnhandled should give an unhandled issue's value",
	);

	assertEquals(
		unwrapUnhandled(subject),
		PATH,
		"unwrapUnhandled should give an unhandled issue's value",
	);

	assertEquals(
		isUnhandled(subject),
		true,
		"reading the value should not handle the issue",
	);
});

Deno.test("expectUnhandled() and unwrapUnhandled() panic once handled, with the issue as cause", () => {
	// Given: a handled issue
	/** The message expectUnhandled panics with. */
	const EXPECTATION = "must still be missing";

	const subject = notFound("dev.json");
	handle(subject, 8080);

	// When: unwrapping its value both ways
	const expected = assertThrows(
		() => expectUnhandled(subject, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectUnhandled should panic with its message once handled",
	);
	const unwrapped = assertThrows(
		() => unwrapUnhandled(subject),
		Panic,
		"Issue unwrap failed!",
		"unwrapUnhandled should panic with its fixed message once handled",
	);

	// Then: each panic carries the issue as its cause
	assertStrictEquals(
		expected.cause,
		subject,
		"expectUnhandled's panic should carry the issue as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		subject,
		"unwrapUnhandled's panic should carry the issue as its cause",
	);
});

Deno.test("unhandledOr() and unhandledOrElse() fall back only once handled", () => {
	// Given: an unhandled and a handled issue
	/** The config path both issues start with. */
	const PATH = "dev.json";

	/** The config path to fall back to. */
	const FALLBACK_PATH = "app.json";

	/** The port the handled issue is handled with. */
	const PORT = 8080;

	const pending = notFound(PATH);
	const done = notFound(PATH);
	handle(done, PORT);

	// When: each is read with a fallback

	// Then: the unhandled one gives its value, the handled one the fallback
	assertEquals(
		unhandledOr(pending, FALLBACK_PATH),
		PATH,
		"unhandledOr should give an unhandled issue's value",
	);

	assertEquals(
		unhandledOr(done, FALLBACK_PATH),
		FALLBACK_PATH,
		"unhandledOr should give the fallback once handled",
	);

	assertEquals(
		unhandledOrElse(pending, () => FALLBACK_PATH),
		PATH,
		"unhandledOrElse should give an unhandled issue's value",
	);

	assertEquals(
		unhandledOrElse(done, (port) => `port ${port}`),
		`port ${PORT}`,
		"unhandledOrElse should compute the fallback from the residue once handled",
	);
});
