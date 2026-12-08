/**
 * `isIssue` recognizes an issue by its shape: one from this copy, one from
 * another copy, and nothing else, not even a struct of another kind.
 */

import { struct } from "@sekhmet/primordials/struct";
import { assertEquals } from "@std/assert";
import { issue } from "./core.ts";
import { isIssue } from "./predicates.ts";

/** The code every issue-shaped value here carries. */
const CODE = "a/B";

/** The message every issue-shaped value here carries. */
const MESSAGE = "Bad.";

/**
 * An object shaped like an issue built by another copy of this package: its
 * params under the shared struct key, with no class of ours behind it.
 */
function issueFromAnotherCopy(params: object): object {
	return { [struct]: params };
}

/** A Proxy whose every trap throws, as a hostile caller might pass. */
function hostileProxy(): object {
	const refuse = (): never => {
		throw new Error("no reads here");
	};

	return new Proxy({}, { get: refuse, has: refuse, ownKeys: refuse });
}

Deno.test("isIssue() recognizes an issue built here", () => {
	// Given: an issue from this copy
	const subject = issue({ value: 1, code: CODE, message: MESSAGE });

	// When: it is checked
	const recognized = isIssue(subject);

	// Then: it is an issue
	assertEquals(recognized, true, "an issue built here should be an issue");
});

Deno.test("isIssue() recognizes an issue from another copy by its shape", () => {
	// Given: an issue-shaped struct from another copy, with and without a hint
	const bare = issueFromAnotherCopy({ value: 1, code: CODE, message: MESSAGE });
	const worded = issueFromAnotherCopy({
		value: undefined,
		code: CODE,
		message: MESSAGE,
		hint: "Fix it.",
		docs: "https://example.com",
	});

	// When: each is checked
	const results = [isIssue(bare), isIssue(worded)];

	// Then: both are issues, though neither is an instance of our class
	assertEquals(
		results,
		[true, true],
		"an issue-shaped struct from another copy should be an issue",
	);
});

Deno.test("isIssue() rejects structs of another kind and malformed issues", () => {
	// Given: an enum's (or a vow's) struct, which shares the key, and issue
	// shapes with a field missing or of the wrong type
	const candidates = [
		issueFromAnotherCopy({ variant: ["Some", 1] }),
		issueFromAnotherCopy({ code: CODE, message: MESSAGE }),
		issueFromAnotherCopy({ value: 1, code: CODE }),
		issueFromAnotherCopy({ value: 1, code: 7, message: MESSAGE }),
		issueFromAnotherCopy({ value: 1, code: CODE, message: MESSAGE, hint: 1 }),
		issueFromAnotherCopy({ value: 1, code: CODE, message: MESSAGE, docs: {} }),
	];

	// When: each is checked
	const results = candidates.map(isIssue);

	// Then: none is an issue
	assertEquals(
		results,
		candidates.map(() => false),
		"a struct without an issue's shape should not be an issue",
	);
});

Deno.test("isIssue() rejects values that hold no struct", () => {
	// Given: values that aren't structs at all, including an error with an
	// issue's wording on its own fields
	const candidates = [
		undefined,
		null,
		CODE,
		1,
		{ value: 1, code: CODE, message: MESSAGE },
		new Error(MESSAGE),
	];

	// When: each is checked
	const results = candidates.map(isIssue);

	// Then: none is an issue
	assertEquals(
		results,
		candidates.map(() => false),
		"a value with no issue struct should not be an issue",
	);
});

Deno.test("isIssue() rejects a hostile or revoked Proxy without throwing", () => {
	// Given: a Proxy whose traps throw, a struct whose params are one, and a
	// revoked Proxy, whose every read throws
	const revocable = Proxy.revocable({}, {});
	revocable.revoke();
	const candidates = [
		hostileProxy(),
		issueFromAnotherCopy(hostileProxy()),
		revocable.proxy,
	];

	// When: each is checked
	const results = candidates.map(isIssue);

	// Then: none is an issue, and the check didn't throw
	assertEquals(
		results,
		candidates.map(() => false),
		"a value whose reads throw should not be an issue",
	);
});

Deno.test("isIssue() rejects an issue of the layout before 0.6.0", () => {
	// Given: an issue as issue 0.5.0 built it, with a state and no value
	const older = issueFromAnotherCopy({
		code: CODE,
		message: MESSAGE,
		state: { variant: ["Unhandled", 1] },
	});

	// When: it is checked
	const recognized = isIssue(older);

	// Then: it is not recognized
	assertEquals(
		recognized,
		false,
		"an issue of the old layout should not be recognized",
	);
});
