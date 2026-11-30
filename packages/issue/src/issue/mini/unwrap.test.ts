import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { handle } from "./handling.ts";
import { isUnhandled } from "./predicates.ts";
import {
	expectResidue,
	expectValue,
	residueOr,
	residueOrElse,
	unwrapResidue,
	unwrapValue,
	valueOr,
	valueOrElse,
} from "./unwrap.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("expectResidue() and unwrapResidue() return a handled issue's residue", () => {
	// Given: a handled issue
	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("dev.json");
	handle(subject, PORT);

	// When: unwrapping it

	// Then: both give the residue
	assertEquals(
		expectResidue(subject, "must be loaded"),
		PORT,
		"expectResidue should give a handled issue's residue",
	);

	assertEquals(
		unwrapResidue(subject),
		PORT,
		"unwrapResidue should give a handled issue's residue",
	);
});

Deno.test("expectResidue() panics with its message while unhandled, with the issue as cause", () => {
	// Given: an unhandled issue
	/** The message expectResidue panics with. */
	const EXPECTATION = "must be loaded";

	const subject = notFound("dev.json");

	// When: expecting a residue
	const thrown = assertThrows(
		() => expectResidue(subject, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectResidue should panic with its message while unhandled",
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

Deno.test("unwrapResidue() panics with a fixed message while unhandled", () => {
	// Given: an unhandled issue
	const subject = notFound("dev.json");

	// When: unwrapping it

	// Then: it panics
	assertThrows(
		() => unwrapResidue(subject),
		Panic,
		"Issue unwrap failed!",
		"unwrapResidue should panic with its fixed message while unhandled",
	);
});

Deno.test("residueOr() falls back while unhandled, without handling the issue", () => {
	// Given: an unhandled issue
	/** The port to fall back to. */
	const FALLBACK_PORT = 80;

	/** The port the issue is handled with. */
	const PORT = 8080;

	const subject = notFound("dev.json");

	// When: reading with a fallback, before and after handling
	const before = residueOr(subject, FALLBACK_PORT);
	const stillUnhandled = isUnhandled(subject);
	handle(subject, PORT);
	const after = residueOr(subject, FALLBACK_PORT);

	// Then: the fallback stood in only while unhandled, and handled nothing
	assertEquals(
		before,
		FALLBACK_PORT,
		"residueOr should give the fallback while unhandled",
	);

	assertEquals(
		stillUnhandled,
		true,
		"reading a fallback should not handle the issue",
	);

	assertEquals(after, PORT, "residueOr should give the residue once handled");
});

Deno.test("residueOrElse() computes from the value while unhandled", () => {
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
	const before = residueOrElse(subject, byPath);
	handle(subject, PORT);
	const after = residueOrElse(subject, byPath);

	// Then: it ran once, on the value, and not once handled
	assertEquals(
		[before, after],
		[DEV_PORT, PORT],
		"residueOrElse should compute from the value, then give the residue",
	);

	assertEquals(calls, 1, "the fallback should run once, while unhandled only");
});

Deno.test("expectValue() and unwrapValue() return an unhandled issue's value", () => {
	// Given: an unhandled issue
	/** The config path the issue starts with. */
	const PATH = "dev.json";

	const subject = notFound(PATH);

	// When: unwrapping its value

	// Then: both give the value, and the issue stays unhandled
	assertEquals(
		expectValue(subject, "still missing"),
		PATH,
		"expectValue should give an unhandled issue's value",
	);

	assertEquals(
		unwrapValue(subject),
		PATH,
		"unwrapValue should give an unhandled issue's value",
	);

	assertEquals(
		isUnhandled(subject),
		true,
		"reading the value should not handle the issue",
	);
});

Deno.test("expectValue() and unwrapValue() panic once handled, with the issue as cause", () => {
	// Given: a handled issue
	/** The message expectValue panics with. */
	const EXPECTATION = "must still be missing";

	const subject = notFound("dev.json");
	handle(subject, 8080);

	// When: unwrapping its value both ways
	const expected = assertThrows(
		() => expectValue(subject, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectValue should panic with its message once handled",
	);
	const unwrapped = assertThrows(
		() => unwrapValue(subject),
		Panic,
		"Issue unwrap failed!",
		"unwrapValue should panic with its fixed message once handled",
	);

	// Then: each panic carries the issue as its cause
	assertStrictEquals(
		expected.cause,
		subject,
		"expectValue's panic should carry the issue as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		subject,
		"unwrapValue's panic should carry the issue as its cause",
	);
});

Deno.test("valueOr() and valueOrElse() fall back only once handled", () => {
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
		valueOr(pending, FALLBACK_PATH),
		PATH,
		"valueOr should give an unhandled issue's value",
	);

	assertEquals(
		valueOr(done, FALLBACK_PATH),
		FALLBACK_PATH,
		"valueOr should give the fallback once handled",
	);

	assertEquals(
		valueOrElse(pending, () => FALLBACK_PATH),
		PATH,
		"valueOrElse should give an unhandled issue's value",
	);

	assertEquals(
		valueOrElse(done, (port) => `port ${port}`),
		`port ${PORT}`,
		"valueOrElse should compute the fallback from the residue once handled",
	);
});
