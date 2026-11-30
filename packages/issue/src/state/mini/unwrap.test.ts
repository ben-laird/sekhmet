import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Handled, Unhandled } from "./core.ts";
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

Deno.test("expectResidue and unwrapResidue return a Handled state's residue", () => {
	// Given: a handled state
	/** The port the handled state settled on. */
	const PORT = 8080;

	const done = Handled<string, number>(PORT);

	// When: its residue is unwrapped both ways

	// Then: both give the residue
	assertEquals(
		expectResidue(done, "loaded"),
		PORT,
		"expectResidue should give a handled state's residue",
	);

	assertEquals(
		unwrapResidue(done),
		PORT,
		"unwrapResidue should give a handled state's residue",
	);
});

Deno.test("expectResidue and unwrapResidue panic on an Unhandled state, with it as the cause", () => {
	// Given: an unhandled state
	/** The message expectResidue panics with. */
	const EXPECTATION = "the config must be loaded";

	/** The message unwrapResidue panics with. */
	const UNWRAP_FAILED = "IssueState unwrap failed!";

	const pending = Unhandled<string, number>("app.json");

	// When: its residue is unwrapped both ways
	const expected = assertThrows(
		() => expectResidue(pending, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectResidue should panic with its message on an unhandled state",
	);
	const unwrapped = assertThrows(
		() => unwrapResidue(pending),
		Panic,
		UNWRAP_FAILED,
		"unwrapResidue should panic on an unhandled state",
	);

	// Then: each panic carries the state as its cause
	assertStrictEquals(
		expected.cause,
		pending,
		"expectResidue's panic should carry the state as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		pending,
		"unwrapResidue's panic should carry the state as its cause",
	);
});

Deno.test("residueOr and residueOrElse fall back for an Unhandled state only", () => {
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
		residueOr(pending, FALLBACK_PORT),
		FALLBACK_PORT,
		"residueOr should give the fallback for an unhandled state",
	);

	assertEquals(
		residueOr(done, FALLBACK_PORT),
		PORT,
		"residueOr should give a handled state's residue",
	);

	assertEquals(
		residueOrElse(pending, (path) => path.length),
		PATH.length,
		"residueOrElse should compute the fallback from an unhandled state's value",
	);

	assertEquals(
		residueOrElse(done, () => FALLBACK_PORT),
		PORT,
		"residueOrElse should give a handled state's residue",
	);
});

Deno.test("expectValue and unwrapValue return an Unhandled state's value", () => {
	// Given: an unhandled state
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	const pending = Unhandled<string, number>(PATH);

	// When: its value is unwrapped both ways

	// Then: both give the value
	assertEquals(
		expectValue(pending, "still missing"),
		PATH,
		"expectValue should give an unhandled state's value",
	);

	assertEquals(
		unwrapValue(pending),
		PATH,
		"unwrapValue should give an unhandled state's value",
	);
});

Deno.test("expectValue and unwrapValue panic on a Handled state, with it as the cause", () => {
	// Given: a handled state
	/** The message expectValue panics with. */
	const EXPECTATION = "the config must still be missing";

	/** The message unwrapValue panics with. */
	const UNWRAP_FAILED = "IssueState unwrap failed!";

	const done = Handled<string, number>(8080);

	// When: its value is unwrapped both ways
	const expected = assertThrows(
		() => expectValue(done, EXPECTATION),
		Panic,
		EXPECTATION,
		"expectValue should panic with its message on a handled state",
	);
	const unwrapped = assertThrows(
		() => unwrapValue(done),
		Panic,
		UNWRAP_FAILED,
		"unwrapValue should panic on a handled state",
	);

	// Then: each panic carries the state as its cause
	assertStrictEquals(
		expected.cause,
		done,
		"expectValue's panic should carry the state as its cause",
	);

	assertStrictEquals(
		unwrapped.cause,
		done,
		"unwrapValue's panic should carry the state as its cause",
	);
});

Deno.test("valueOr and valueOrElse fall back for a Handled state only", () => {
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
		valueOr(pending, FALLBACK_PATH),
		PATH,
		"valueOr should give an unhandled state's value",
	);

	assertEquals(
		valueOr(done, FALLBACK_PATH),
		FALLBACK_PATH,
		"valueOr should give the fallback for a handled state",
	);

	assertEquals(
		valueOrElse(pending, () => FALLBACK_PATH),
		PATH,
		"valueOrElse should give an unhandled state's value",
	);

	assertEquals(
		valueOrElse(done, (port) => `port ${port}`),
		`port ${PORT}`,
		"valueOrElse should compute the fallback from a handled state's residue",
	);
});
