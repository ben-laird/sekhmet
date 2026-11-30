import { Pending, Ready } from "@sekhmet/enum/poll";
import { Ok } from "@sekhmet/enum/result";
import { Lifetime, Phase } from "@sekhmet/lifetime";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** What the lifetimes end with. */
type Cause = "shutdown" | "done";

Deno.test("a lifetime set to end on a throwing map of another's ending stays alive, and the throw is reported once", () => {
	// Given: a parent and a child lifetime, the child set to end when a mapping
	// of the parent's ending dispatches, and a mapping that throws
	/** The cause the parent ends with. */
	const SHUTDOWN: Cause = "shutdown";

	/** The value the child holds. */
	const CONNECTION = "conn";

	const { panics, reported } = recordingPanicRuntime();
	const parent = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const child = new Lifetime<string, Cause>({ value: CONNECTION, panics });
	const boom = new Error("the mapping failed");
	child.endWhen(
		parent.ending.map((): Cause => {
			throw boom;
		}),
	);

	// When: the parent ends
	parent.end(SHUTDOWN);

	// Then: the parent's teardown succeeded, the mapping's throw was reported
	// once, and the child, never told to end, is still alive with its value.
	// Pinned, not decided: nothing ends the child once its trigger is poisoned.
	assertEquals(
		parent.ended.poll(),
		Ready(Ok(SHUTDOWN)),
		"the parent should end cleanly: a listener's panic is not its cleanup's",
	);

	assertEquals(
		reported,
		[boom],
		"the mapping's throw should be reported once, by the listener's boundary",
	);

	assertEquals(
		child.phase(),
		new Phase<string, Cause>("Alive", CONNECTION),
		"the child should stay alive when the signal it ends on is poisoned",
	);
});

Deno.test("reading a poisoned map of a lifetime's ending panics on poll, and a wait or vow of it never settles", async () => {
	// Given: a lifetime, a mapping of its ending that throws, and a first
	// listener that runs the mapping when the lifetime ends
	/** The cause the lifetime ends with. */
	const SHUTDOWN: Cause = "shutdown";

	/** The message of every read of a poisoned mapped signal. */
	const POISONED_MESSAGE =
		"map's mapping panicked earlier; this signal is poisoned";

	/** The reports: the mapping's throw, then a poison panic each for the wait and the vow. */
	const REPORT_COUNT = 3;

	/** What the bounding promise settles with, proving the wait still pending. */
	const STILL_PENDING = "still pending";

	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const boom = new Error("the mapping failed");
	const mapped = app.ending.map((): Cause => {
		throw boom;
	});
	mapped.whenDispatched(() => undefined);
	app.end(SHUTDOWN);

	// When: the poisoned signal is polled, waited on and turned into a vow,
	// the wait bounded by a promise the test settles itself
	const polling = (): unknown => mapped.poll();
	const waiting = mapped.wait();
	const vow = mapped.toVow();
	const { promise: bound, resolve: release } =
		Promise.withResolvers<typeof STILL_PENDING>();
	release(STILL_PENDING);
	const first = await Promise.race([waiting, bound]);

	// Then: a poll throws the poison panic, whose cause is the first throw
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

		assertEquals(
			poison.cause,
			boom,
			"each poison panic should carry the mapping's throw as its cause",
		);
	}
});

Deno.test("a throwing map of a lifetime's ended vow is reported once through dispatch's boundary", () => {
	// Given: a lifetime, a vow of its end report, and a map of it that throws
	/** The cause the lifetime ends with. */
	const DONE: Cause = "done";

	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const boom = new Error("the mapping failed");
	const mapped = app.ended.toVow().map(() => {
		throw boom;
	});

	// When: the lifetime ends
	const ended = app.end(DONE);

	// Then: the end did not throw and its report is clean, the mapping's throw
	// was reported once, by the ended signal's listener boundary, and the
	// mapped vow never resolved
	assertEquals(
		ended.poll(),
		Ready(Ok(DONE)),
		"a throw in a dependent of the end report should not fail the teardown",
	);

	assertEquals(
		reported,
		[boom],
		"the mapping's throw should be reported once, through dispatch's boundary",
	);

	assertEquals(
		mapped.poll(),
		Pending(),
		"a vow whose mapping threw should stay pending",
	);
});
