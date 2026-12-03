/**
 * `readIssue` reads a value as an issue once, so what it hands back stays
 * what was read, even when the value would answer differently later.
 */

import { getStructParams, struct } from "@sekhmet/primordials/struct";
import {
	assertEquals,
	assertInstanceOf,
	assertNotStrictEquals,
	assertStrictEquals,
} from "@std/assert";
import { code, hint, message, value } from "./accessors.ts";
import { Issue, issue } from "./core.ts";
import { isIssue } from "./predicates.ts";
import { readIssue } from "./read.ts";

/** The code every issue here carries. */
const CODE = "a/B";

/** The message every issue here carries. */
const MESSAGE = "Bad.";

/**
 * An issue whose `code` answers {@linkcode CODE} on its first read and a
 * number on every read after, as a getter on another copy's struct could.
 */
function fickleIssue(): Issue<unknown> {
	const subject = issue<unknown>({ value: 1, code: CODE, message: MESSAGE });
	let reads = 0;
	Object.defineProperty(getStructParams(subject), "code", {
		get: (): unknown => {
			reads += 1;
			return reads === 1 ? CODE : 42;
		},
	});

	return subject;
}

Deno.test("readIssue() returns a new issue of this copy with what was read", () => {
	// Given: an issue-shaped struct from another copy, with a hint
	const facts = { path: "app.json" };
	const foreign = {
		[struct]: { value: facts, code: CODE, message: MESSAGE, hint: "Fix it." },
	};

	// When: it is read
	const snapshot = readIssue(foreign);

	// Then: it is a new issue of this copy, worded as read, sharing the value
	assertInstanceOf(snapshot, Issue, "the snapshot should be this copy's Issue");

	assertNotStrictEquals<unknown>(
		snapshot,
		foreign,
		"the snapshot should be a new issue",
	);

	assertEquals(
		[code(snapshot), message(snapshot), hint(snapshot)],
		[CODE, MESSAGE, "Fix it."],
		"the snapshot should hold the wording that was read",
	);

	assertStrictEquals(
		value(snapshot),
		facts,
		"the snapshot should share the value, not copy it",
	);
});

Deno.test("readIssue() returns undefined for a value that isn't an issue", () => {
	// Given: values without an issue's shape, one of them a revoked Proxy
	const revocable = Proxy.revocable({}, {});
	revocable.revoke();
	const candidates = [
		undefined,
		new Error(MESSAGE),
		{ [struct]: { variant: ["Some", 1] } },
		revocable.proxy,
	];

	// When: each is read
	const snapshots = candidates.map(readIssue);

	// Then: none reads as an issue, and nothing threw
	assertEquals(
		snapshots,
		candidates.map(() => undefined),
		"a value without an issue's shape should read as undefined",
	);
});

Deno.test("readIssue() keeps what it read when the value changes its answer", () => {
	// Given: an issue-shaped struct whose code getter answers once, then lies
	const fickle = fickleIssue();

	// When: it is read, then checked again
	const snapshot = readIssue(fickle);
	const stillAnIssue = isIssue(fickle);

	// Then: the snapshot keeps the first answer, whatever the value says now
	assertEquals(
		snapshot === undefined ? undefined : [code(snapshot), code(snapshot)],
		[CODE, CODE],
		"the snapshot's code should stay what was read",
	);

	assertEquals(
		stillAnIssue,
		false,
		"the value itself should no longer pass as an issue",
	);
});
