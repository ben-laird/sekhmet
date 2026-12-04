/**
 * What a throwing mapping does to the signals chained off a lifetime's end.
 * A `@sekhmet/dispatch` `map` of a `@sekhmet/lifetime` ending that throws
 * poisons the mapped signal: the throw is reported once through
 * `@sekhmet/panic`, later reads panic or never settle, and neither the
 * lifetime's teardown nor its end report is harmed.
 *
 * @module
 */

import { Pending, Ready } from "@sekhmet/enum/poll";
import { Ok } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import { Lifetime } from "@sekhmet/lifetime";
import { Alive } from "@sekhmet/lifetime/phase";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** What the lifetimes end with. */
type Cause = "shutdown" | "done";

/** The cause a lifetime ends with while a signal chained off it is live. */
const SHUTDOWN: Cause = "shutdown";

/** The cause a lifetime ends with in the end-report scenario. */
const DONE: Cause = "done";

/** The value the child lifetime holds. */
const CONNECTION = "conn";

/** The message of every read of a poisoned mapped signal. */
const POISONED_MESSAGE =
	"map's mapping panicked earlier; this signal is poisoned";

/** The code of the issue that causes every read's poison panic. */
const POISONED_CODE = "dispatch/Poisoned";

/** The reports: the mapping's throw, then a poison panic each for the wait and the vow. */
const REPORT_COUNT = 3;

/** What {@link settledSoFar} answers for a promise that hasn't settled yet. */
const STILL_PENDING = "still pending";

/**
 * A mapping that always throws `error`, to poison the signal it maps.
 *
 * @param error What the mapping throws
 * @returns The throwing mapping
 */
function throwing(error: Error): () => never {
	return () => {
		throw error;
	};
}

/**
 * What `promise` has settled with so far, or {@link STILL_PENDING}, without
 * waiting on it: the race's other side is already resolved, so it never hangs.
 *
 * @param promise The promise to look at
 * @returns Its value if it has already settled, else {@link STILL_PENDING}
 */
function settledSoFar<T>(
	promise: Promise<T>,
): Promise<T | typeof STILL_PENDING> {
	const { promise: bound, resolve: release } =
		Promise.withResolvers<typeof STILL_PENDING>();
	release(STILL_PENDING);
	return Promise.race([promise, bound]);
}

Deno.test("a lifetime set to end on a throwing map of another's ending stays alive, and the throw is reported once", () => {
	// Given: a parent and a child lifetime
	const { panics, reported } = recordingPanicRuntime();
	const parent = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const child = new Lifetime<string, Cause>({ value: CONNECTION, panics });

	// Given: the child set to end on a mapping of the parent's ending that
	// throws
	const boom = new Panic({ message: "the mapping failed", cause: null });
	child.endWhen(parent.ending.map(throwing(boom)));

	// When: the parent ends
	parent.end(SHUTDOWN);

	// Then: the parent's teardown succeeded
	assertEquals(
		parent.ended.poll(),
		Ready(Ok(SHUTDOWN)),
		"the parent should end cleanly: a listener's panic is not its cleanup's",
	);

	// Then: the mapping's throw was reported once
	assertEquals(
		reported,
		[boom],
		"the mapping's throw should be reported once, by the listener's boundary",
	);

	// Then: the child, never told to end, is still alive with its value.
	// Pinned, not decided: nothing ends the child once its trigger is poisoned.
	assertEquals(
		child.phase(),
		Alive<string, Cause>(CONNECTION),
		"the child should stay alive when the signal it ends on is poisoned",
	);
});

Deno.test("reading a poisoned map of a lifetime's ending panics on poll, and a wait or vow of it never settles", async () => {
	// Given: a lifetime, and a mapping of its ending that throws
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const boom = new Panic({ message: "the mapping failed", cause: null });
	const mapped = app.ending.map(throwing(boom));

	// Given: a first listener on the mapped signal, and the lifetime ended
	// The first reader takes the mapping's throw; a listener's boundary
	// reports it, so every later read sees only the poison.
	mapped.whenDispatched(() => undefined);
	app.end(SHUTDOWN);

	// When: the poisoned signal is polled, waited on and turned into a vow,
	// the wait read without waiting on it
	const polling = (): unknown => mapped.poll();
	const waiting = mapped.wait();
	const vow = mapped.toVow();
	const first = await settledSoFar(waiting);

	// Then: a poll throws the poison panic, whose issue holds the first throw
	assertThrows(
		polling,
		Panic,
		POISONED_MESSAGE,
		"polling a poisoned mapped signal should panic, not return Pending",
	);

	// Then: neither the wait nor the vow settles. Pinned, not decided: a
	// reader of a poisoned signal has no way to learn it failed but the hook.
	assertEquals(
		first,
		STILL_PENDING,
		"a wait on a poisoned mapped signal should still be pending",
	);

	assertEquals(
		vow.poll(),
		Pending(),
		"a vow of a poisoned mapped signal should still be pending",
	);

	// Then: the first throw was reported once, and each later reader's
	// boundary reported its own poison panic, caused by the first throw
	assertEquals(
		reported.length,
		REPORT_COUNT,
		"the first throw and one poison panic per later listener should be reported",
	);

	assertEquals(
		reported[0],
		boom,
		"the mapping's own throw should be reported first, once",
	);

	for (const poison of reported.slice(1)) {
		assertInstanceOf(
			poison,
			Panic,
			"each later listener's report should be a poison panic",
		);

		const cause = readIssue(poison.cause);

		assertEquals(
			cause?.code(),
			POISONED_CODE,
			"each poison panic's cause should be a dispatch/Poisoned issue",
		);

		assertEquals(
			cause?.value(),
			{ cause: boom },
			"each poison issue should hold the mapping's throw as its cause",
		);
	}
});

Deno.test("a throwing map of a lifetime's ended vow is reported once through dispatch's boundary", () => {
	// Given: a lifetime, and a throwing map of a vow of its end report
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const boom = new Panic({ message: "the mapping failed", cause: null });
	const mapped = app.ended.toVow().map(throwing(boom));

	// When: the lifetime ends
	const ended = app.end(DONE);

	// Then: the end did not throw and its report is clean
	assertEquals(
		ended.poll(),
		Ready(Ok(DONE)),
		"a throw in a dependent of the end report should not fail the teardown",
	);

	// Then: the mapping's throw was reported once, by the ended signal's
	// listener boundary
	assertEquals(
		reported,
		[boom],
		"the mapping's throw should be reported once, through dispatch's boundary",
	);

	// Then: the mapped vow never resolved
	assertEquals(
		mapped.poll(),
		Pending(),
		"a vow whose mapping threw should stay pending",
	);
});
