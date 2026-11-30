import { assertEquals } from "@std/assert";
import { untilAborted } from "./until-aborted.ts";

Deno.test("untilAborted rejects with the signal's reason once it aborts", async () => {
	// Given: a signal not yet aborted, and the promise waiting on it
	/** What the controller aborts with. */
	const REASON = "shutdown";

	const controller = new AbortController();
	const waiting = untilAborted(controller.signal);

	// When: the signal aborts
	controller.abort(REASON);
	const reason = await waiting.catch((error: unknown) => error);

	// Then: the promise rejected with the abort reason
	assertEquals(
		reason,
		REASON,
		"untilAborted should reject with the signal's abort reason",
	);
});

Deno.test("untilAborted rejects at once for a signal that has already aborted", async () => {
	// Given: a signal that has already aborted
	/** What the controller aborts with. */
	const REASON = "shutdown";

	const controller = new AbortController();
	controller.abort(REASON);

	// When: the promise waits on it
	const reason = await untilAborted(controller.signal).catch(
		(error: unknown) => error,
	);

	// Then: it rejected with the abort reason
	assertEquals(
		reason,
		REASON,
		"untilAborted should reject with the reason of a signal already aborted",
	);
});

Deno.test("untilAborted stays pending while the signal has not aborted", async () => {
	// Given: a signal that never aborts
	/** What the race settles with when the wait is still pending. */
	const STILL_PENDING = "pending";

	const controller = new AbortController();

	// When: the wait races an already-settled promise
	const first = await Promise.race([
		untilAborted(controller.signal),
		Promise.resolve(STILL_PENDING),
	]);

	// Then: the settled promise wins, so the wait was still pending
	assertEquals(
		first,
		STILL_PENDING,
		"untilAborted should not settle before its signal aborts",
	);
});
