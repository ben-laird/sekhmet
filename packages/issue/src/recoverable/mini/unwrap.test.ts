import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Handled, Unhandled } from "./core.ts";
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

Deno.test("expectHandled and unwrapHandled return a Handled state's residue", () => {
	// Given: a handled state
	/** The port the handled state settled on. */
	const PORT = 8080;

	const done = Handled<string, number>(PORT);

	// When: its residue is unwrapped both ways

	// Then: both give the residue
	assertEquals(
		expectHandled(done, "loaded"),
		PORT,
		"expectHandled should give a handled state's residue",
	);

	assertEquals(
		unwrapHandled(done),
		PORT,
		"unwrapHandled should give a handled state's residue",
	);
});

Deno.test("expectHandled and unwrapHandled panic on an Unhandled state, with it as the cause", () => {
	// Given: an unhandled state
	/** The message expectHandled panics with. */
	const EXPECTATION = "the config must be loaded";

	/** The message unwrapHandled panics with. */
	const UNWRAP_FAILED = "Recoverable unwrap failed!";

	const pending = Unhandled<string, number>("app.json");

	// When: its residue is unwrapped both ways
	const expected = assertThrows(
		() => expectHandled(pending, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectHandled should panic with its message on an unhandled state",
	);
	const unwrapped = assertThrows(
		() => unwrapHandled(pending),
		Panic,
		UNWRAP_FAILED,
		"unwrapHandled should panic on an unhandled state",
	);

	// Then: each panic carries the state as its cause
	assertStrictEquals(
		expected.cause,
		pending,
		"expectHandled's panic should carry the state as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		pending,
		"unwrapHandled's panic should carry the state as its cause",
	);
});

Deno.test("handledOr and handledOrElse fall back for an Unhandled state only", () => {
	// Given: an unhandled and a handled state
	/** The config path the unhandled state holds; its length is the computed fallback. */
	const PATH = "dev.json";

	/** The port the handled state settled on. */
	const PORT = 8080;

	/** The port to fall back to. */
	const FALLBACK_PORT = 80;

	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// When: each is read with a fallback

	// Then: the handled one gives its residue, the unhandled one the fallback
	assertEquals(
		handledOr(pending, FALLBACK_PORT),
		FALLBACK_PORT,
		"handledOr should give the fallback for an unhandled state",
	);

	assertEquals(
		handledOr(done, FALLBACK_PORT),
		PORT,
		"handledOr should give a handled state's residue",
	);

	assertEquals(
		handledOrElse(pending, (path) => path.length),
		PATH.length,
		"handledOrElse should compute the fallback from an unhandled state's value",
	);

	assertEquals(
		handledOrElse(done, () => FALLBACK_PORT),
		PORT,
		"handledOrElse should give a handled state's residue",
	);
});

Deno.test("expectUnhandled and unwrapUnhandled return an Unhandled state's value", () => {
	// Given: an unhandled state
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	const pending = Unhandled<string, number>(PATH);

	// When: its value is unwrapped both ways

	// Then: both give the value
	assertEquals(
		expectUnhandled(pending, "still missing"),
		PATH,
		"expectUnhandled should give an unhandled state's value",
	);

	assertEquals(
		unwrapUnhandled(pending),
		PATH,
		"unwrapUnhandled should give an unhandled state's value",
	);
});

Deno.test("expectUnhandled and unwrapUnhandled panic on a Handled state, with it as the cause", () => {
	// Given: a handled state
	/** The message expectUnhandled panics with. */
	const EXPECTATION = "the config must still be missing";

	/** The message unwrapUnhandled panics with. */
	const UNWRAP_FAILED = "Recoverable unwrap failed!";

	const done = Handled<string, number>(8080);

	// When: its value is unwrapped both ways
	const expected = assertThrows(
		() => expectUnhandled(done, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectUnhandled should panic with its message on a handled state",
	);
	const unwrapped = assertThrows(
		() => unwrapUnhandled(done),
		Panic,
		UNWRAP_FAILED,
		"unwrapUnhandled should panic on a handled state",
	);

	// Then: each panic carries the state as its cause
	assertStrictEquals(
		expected.cause,
		done,
		"expectUnhandled's panic should carry the state as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		done,
		"unwrapUnhandled's panic should carry the state as its cause",
	);
});

Deno.test("unhandledOr and unhandledOrElse fall back for a Handled state only", () => {
	// Given: an unhandled and a handled state
	/** The config path the unhandled state holds. */
	const PATH = "dev.json";

	/** The port the handled state settled on. */
	const PORT = 8080;

	/** The config path to fall back to. */
	const FALLBACK_PATH = "app.json";

	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// When: each is read with a fallback

	// Then: the unhandled one gives its value, the handled one the fallback
	assertEquals(
		unhandledOr(pending, FALLBACK_PATH),
		PATH,
		"unhandledOr should give an unhandled state's value",
	);

	assertEquals(
		unhandledOr(done, FALLBACK_PATH),
		FALLBACK_PATH,
		"unhandledOr should give the fallback for a handled state",
	);

	assertEquals(
		unhandledOrElse(pending, () => FALLBACK_PATH),
		PATH,
		"unhandledOrElse should give an unhandled state's value",
	);

	assertEquals(
		unhandledOrElse(done, (port) => `port ${port}`),
		`port ${PORT}`,
		"unhandledOrElse should compute the fallback from a handled state's residue",
	);
});
