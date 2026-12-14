/** The mini `RollbackReason`: its variants, predicates, accessors and unwraps. */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import {
	Aborted,
	aborted,
	expectAborted,
	isAborted,
	isAbortedAnd,
	isPanicked,
	isPanickedAnd,
	Panicked,
	panicked,
	unwrapAborted,
	unwrapPanicked,
} from "./mod.ts";

Deno.test("Aborted holds the body's error", () => {
	/** The error the body returned. */
	const ERR = "overdrawn";

	// Given: the reason of a body that returned Err
	const reason = Aborted(ERR);

	// When: it is read
	const read = aborted(reason);

	// Then: it is Aborted, holds the error, and isn't Panicked
	assert(isAborted(reason), "it should be Aborted");

	assert(
		isAbortedAnd(reason, (err) => err === ERR),
		"its error should pass a predicate on it",
	);

	assertFalse(isPanicked(reason), "it should not be Panicked");

	assertEquals(unwrap(read), ERR, "aborted should read the error");

	assertEquals(unwrapAborted(reason), ERR, "unwrapAborted should take it");

	assert(isNone(panicked(reason)), "panicked should read None");
});

Deno.test("Panicked holds the payload", () => {
	// Given: the reason of a body that threw
	const payload = new Error("boom");
	const reason = Panicked(payload);

	// When: it is read
	const read = panicked(reason);

	// Then: it is Panicked, holds the payload, and isn't Aborted
	assert(isPanicked(reason), "it should be Panicked");

	assert(
		isPanickedAnd(reason, (thrown) => thrown === payload),
		"its payload should pass a predicate on it",
	);

	assertFalse(isAborted(reason), "it should not be Aborted");

	assertEquals(unwrap(read), payload, "panicked should read the payload");

	assertEquals(
		unwrapPanicked(reason),
		payload,
		"unwrapPanicked should take it",
	);

	assert(isNone(aborted(reason)), "aborted should read None");
});

Deno.test("an unwrap of the other variant panics", () => {
	/** The message the failed expect panics with. */
	const MESSAGE = "the body should have returned Err";

	// Given: the reason of a body that threw
	const reason = Panicked("boom");

	// When / Then: expecting Aborted panics with the message
	assertThrows(
		() => expectAborted(reason, MESSAGE),
		Panic,
		MESSAGE,
		"expectAborted on Panicked should panic",
	);
});
