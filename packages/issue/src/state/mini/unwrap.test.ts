import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Handled, Unhandled } from "./core.ts";
import {
	expectResidue,
	residueOr,
	residueOrElse,
	unwrapResidue,
} from "./unwrap.ts";

Deno.test("expectResidue and unwrapResidue return a Handled state's residue", () => {
	// Given: a handled state
	const done = Handled<string, number>(8080);

	// When: its residue is unwrapped both ways
	// Then: both give the residue
	assertEquals(expectResidue(done, "loaded"), 8080);
	assertEquals(unwrapResidue(done), 8080);
});

Deno.test("expectResidue and unwrapResidue panic on an Unhandled state, with it as the cause", () => {
	// Given: an unhandled state
	const pending = Unhandled<string, number>("app.json");

	// When: its residue is unwrapped both ways
	const expected = assertThrows(
		() => expectResidue(pending, "the config must be loaded"),
		Panic,
		"the config must be loaded",
	);
	const unwrapped = assertThrows(
		() => unwrapResidue(pending),
		Panic,
		"IssueState unwrap failed!",
	);

	// Then: each panic carries the state as its cause
	assertStrictEquals(expected.cause, pending);
	assertStrictEquals(unwrapped.cause, pending);
});

Deno.test("residueOr and residueOrElse fall back for an Unhandled state only", () => {
	// Given: an unhandled and a handled state
	const pending = Unhandled<string, number>("dev.json");
	const done = Handled<string, number>(8080);

	// When: each is read with a fallback
	// Then: the handled one gives its residue, the unhandled one the fallback
	assertEquals(residueOr(pending, 80), 80);
	assertEquals(residueOr(done, 80), 8080);
	assertEquals(
		residueOrElse(pending, (path) => path.length),
		8,
	);
	assertEquals(
		residueOrElse(done, () => 80),
		8080,
	);
});
