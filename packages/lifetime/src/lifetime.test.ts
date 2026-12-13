import { DispatchController, DispatchSignal } from "@sekhmet/dispatch";
import * as enumMini from "@sekhmet/enum/core/mini";
import { None, Option, Some } from "@sekhmet/enum/option";
import { Ready } from "@sekhmet/enum/poll";
import { Ok, Result } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import {
	definePanicRuntime,
	hookFailureInfo,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic";
import { Vow } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { type EndReport, Lifetime, Phase, Registration } from "@/mod.ts";

type Cause = "done" | "canceled" | "shutdown";

/**
 * A promise that keeps every promise its `then` returns, so a test can catch
 * a double fault escaping a callback instead of leaving it unhandled.
 */
class WatchedPromise<T> extends Promise<T> {
	readonly derived: Promise<unknown>[] = [];

	// biome-ignore lint/suspicious/noThenProperty: it overrides Promise's own then
	override then<A = T, B = never>(
		onFulfilled?: ((value: T) => A | PromiseLike<A>) | null,
		onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
	): Promise<A | B> {
		const next = super.then(onFulfilled, onRejected);
		this.derived.push(next);
		return next;
	}
}

/** A watched promise that rejects with `reason` once `reject` is called. */
function watchedRejection(reason: unknown): {
	readonly promise: WatchedPromise<never>;
	readonly reject: () => void;
} {
	let fail!: (reason: unknown) => void;
	const promise = new WatchedPromise<never>((_resolve, reject) => {
		fail = reject;
	});
	return { promise, reject: () => fail(reason) };
}

/** What escaped the first callback the boundary gave `promise`. */
function escapedFrom(promise: WatchedPromise<unknown>): Promise<unknown> {
	const [callback] = promise.derived;

	assert(callback !== undefined, "the boundary should have called then");
	return callback.then(
		() => undefined,
		(reason: unknown) => reason,
	);
}

/** A panic runtime that records what its hook reports. */
function recordingPanics(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

/** A panic runtime whose hook throws: every panic it reports is a double fault. */
function brokenPanics(): PanicRuntime {
	const panics = definePanicRuntime();
	panics.setHook(() => {
		throw new Error("reporter offline");
	});
	return panics;
}

/** A root holding nothing, ending with "shutdown" under `using`. */
function app(): Lifetime<undefined, Cause> {
	return new Lifetime<undefined, Cause>({
		value: undefined,
		panics: recordingPanics().panics,
		disposeCause: "shutdown",
	});
}

/** The report `ended` has dispatched, failing if it hasn't yet. */
function reportOf<C>(lifetime: Lifetime<unknown, C>): EndReport<C> {
	return lifetime.ended.poll().expectReady("the lifetime should have ended");
}

Deno.test("the value exists only while Alive", () => {
	// Given: a child holding a connection-like value
	/** The port the connection-like value holds. */
	const PORT = 5432;

	const root = app();
	const conn = root.child({ value: { port: PORT } });

	// When: it's read while alive, then after ending
	const before = conn.with((c) => c.port);
	conn.end("done");
	const after = conn.with((c) => c.port);

	// Then: Some while alive, None after, and the phase says why
	assertEquals(before, Some(PORT), "a live lifetime should lend its value");

	assertEquals(after, None(), "an ended lifetime should lend nothing");

	assertEquals(conn.value(), None(), "an ended lifetime should hold no value");

	assert(
		enumMini.isolate(conn.phase(), "Ended"),
		"the phase should say the lifetime has ended",
	);
});

Deno.test("value and with hand out main Options, so they chain", () => {
	// Given: a child holding a connection-like value
	/** The port the connection-like value holds. */
	const PORT = 5432;

	const conn = app().child({ value: { port: PORT } });

	// When: it's read with value and with
	const value = conn.value();
	const port = conn.with((c) => c.port);

	// Then: both are main Options, read with methods
	assertInstanceOf(value, Option, "value should hand out a main Option");

	assertInstanceOf(port, Option, "with should hand out a main Option");

	assertEquals(
		port.map((p) => p + 1).unwrapOr(0),
		PORT + 1,
		"with's Option should chain with main methods",
	);

	assertEquals(
		value.isSome(),
		true,
		"a live lifetime's value should be Some, read with a main method",
	);
});

Deno.test("phase hands out a main Phase, whose Ended report is a main Result", () => {
	// Given: a lifetime with one cleanup
	/** Why the lifetime ends. */
	const CAUSE = "done";

	const conn = app().child({ value: "conn" });
	conn.defer(() => {});

	// When: its phase is read before and after it ends
	const alive = conn.phase();
	conn.end(CAUSE);
	const ended = conn.phase();

	// Then: both are main Phases, and Ended holds the very report ended dispatched
	assertInstanceOf(
		alive,
		Phase,
		"a live lifetime's phase should be a main Phase",
	);

	assertInstanceOf(
		ended,
		Phase,
		"an ended lifetime's phase should be a main Phase",
	);
	const report = enumMini.match(ended)({
		Alive: () => undefined,
		Ending: () => undefined,
		Ended: (report) => report,
	});

	assertInstanceOf(report, Result, "Ended's report should be a main Result");

	assertEquals(
		report.unwrapOr("canceled"),
		CAUSE,
		"a clean end's report should be Ok of the cause",
	);
	const dispatched = conn.ended.poll();

	assert(
		report === dispatched.expectReady("ended should have dispatched"),
		"Ended should hold the very report ended dispatched",
	);
});

Deno.test("ended and end hand out main Result reports", async () => {
	// Given: a lifetime whose cleanup throws, under a quiet runtime
	/** Why the lifetime ends. */
	const CAUSE = "done";

	const { panics } = recordingPanics();
	const conn = new Lifetime<undefined, Cause>({ value: undefined, panics });
	conn.defer(() => {
		throw new Error("socket already closed");
	});

	// When: it ends, and its report is awaited
	const report = await conn.end(CAUSE).wait();

	// Then: the report is a main Result, read with methods
	assertInstanceOf(report, Result, "end's report should be a main Result");

	assertEquals(
		report.isErr(),
		true,
		"a failed cleanup should make the report Err",
	);

	assertEquals(
		report.unwrapErr().cause,
		CAUSE,
		"the failure should carry the cause the lifetime ended with",
	);

	assertInstanceOf(
		await conn.ended.wait(),
		Result,
		"ended's report should be a main Result",
	);
});

Deno.test("defer hands out a main Registration, whose AfterEnd vow is main", async () => {
	// Given: a lifetime that has ended
	const conn = app().child({ value: "conn" });
	const early = conn.defer(() => {});
	conn.end("done");

	// When: a cleanup is deferred after the end
	const late = conn.defer(() => {});

	// Then: both registrations are main, and AfterEnd's vow settles a main Result
	assertInstanceOf(
		early,
		Registration,
		"a registration while alive should be a main Registration",
	);

	assertInstanceOf(
		late,
		Registration,
		"a registration after the end should be a main Registration",
	);

	assert(
		enumMini.isolate(late, "AfterEnd"),
		"a cleanup deferred after the end should be AfterEnd",
	);
	const ran = enumMini.union(late);

	assertInstanceOf(ran, Vow, "AfterEnd should hold a main Vow");
	const outcome = await ran.wait();

	assertInstanceOf(
		outcome,
		Result,
		"AfterEnd's vow should settle a main Result",
	);

	assertEquals(
		outcome.isOk(),
		true,
		"a late cleanup that succeeds should settle Ok",
	);
});

/** A promise a test settles by hand, for a cleanup that waits on it. */
function closingGate(): {
	readonly closing: Promise<void>;
	readonly close: () => void;
} {
	let close!: () => void;
	const closing = new Promise<void>((resolve) => {
		close = resolve;
	});
	return { closing, close };
}

Deno.test("phase and defer hand out main Ending and DuringEnd while a teardown runs", async () => {
	// Given: a lifetime whose only cleanup waits on a promise the test settles
	const conn = app().child({ value: "conn" });
	const { closing, close } = closingGate();
	conn.defer(() => closing);

	// When: it ends, and a cleanup is deferred while the teardown runs
	conn.end("done");
	const ending = conn.phase();
	const joined = conn.defer(() => {});

	// Then: the phase is a main Ending, and the registration a main DuringEnd
	assertInstanceOf(
		ending,
		Phase,
		"an ending lifetime's phase should be a main Phase",
	);

	assert(
		enumMini.isolate(ending, "Ending"),
		"a lifetime whose teardown runs should be Ending",
	);

	assertInstanceOf(
		joined,
		Registration,
		"a registration during the end should be a main Registration",
	);

	assert(
		enumMini.isolate(joined, "DuringEnd"),
		"a cleanup deferred during the teardown should be DuringEnd",
	);
	close();
	await conn.ended.wait();
});

Deno.test("a pending AfterEnd vow is a main Vow that settles to a main Result", async () => {
	// Given: a lifetime that has ended, and an async cleanup the test settles
	const conn = app().child({ value: "conn" });
	conn.end("done");
	const { closing, close } = closingGate();

	// When: the cleanup is deferred after the end
	const late = conn.defer(() => closing);

	// Then: AfterEnd holds a main Vow, pending until the cleanup settles
	assertInstanceOf(
		late,
		Registration,
		"a registration after the end should be a main Registration",
	);

	assert(
		enumMini.isolate(late, "AfterEnd"),
		"a cleanup deferred after the end should be AfterEnd",
	);
	const ran = enumMini.union(late);

	assertInstanceOf(ran, Vow, "AfterEnd should hold a main Vow");

	assert(
		ran.value().isNone(),
		"AfterEnd's vow should be pending while the cleanup runs",
	);

	// When: the cleanup settles
	close();
	const outcome = await ran.wait();

	// Then: the vow settles to a main Result
	assertInstanceOf(
		outcome,
		Result,
		"AfterEnd's vow should settle a main Result",
	);

	assertEquals(
		outcome.isOk(),
		true,
		"a late cleanup that succeeds should settle Ok",
	);
});

Deno.test("the phase is Ending while an async teardown runs", async () => {
	// Given: a lifetime whose cleanup awaits
	/** Why the lifetime ends. */
	const CAUSE = "canceled";

	const root = app();
	root.defer(() => Promise.resolve());

	// When: it ends
	root.end(CAUSE);
	const during = root.phase();
	await root.ended.wait();

	// Then: Ending with the cause, then Ended
	assertEquals(
		enumMini.match(during)({
			Alive: () => "alive",
			Ending: (cause) => `ending: ${cause}`,
			Ended: () => "ended",
		}),
		`ending: ${CAUSE}`,
		"a lifetime should be Ending, with its cause, while an async cleanup runs",
	);

	assert(
		enumMini.isolate(root.phase(), "Ended"),
		"a lifetime should be Ended once its teardown finishes",
	);
});

Deno.test("teardown runs in reverse acquisition order, cleanups and children alike", () => {
	// Given: cleanups and children acquired in an interleaved order
	const root = app();
	const order: string[] = [];
	root.defer(() => void order.push("cleanup 1"));
	root.child({ value: "a" }).defer(() => void order.push("child a"));
	root.defer(() => void order.push("cleanup 2"));
	root.child({ value: "b" }).defer(() => void order.push("child b"));

	// When: the root ends
	root.end("done");

	// Then: last acquired, first released, like RAII
	assertEquals(
		order,
		["child b", "cleanup 2", "child a", "cleanup 1"],
		"the last acquired should be the first released, cleanup or child",
	);
});

Deno.test("ending is one-way and idempotent: the first cause wins", () => {
	// Given: a lifetime
	/** The cause the lifetime is ended with first. */
	const FIRST = "canceled";

	/** The cause it is ended with again, which should lose. */
	const SECOND = "done";

	const root = app();

	// When: it's ended twice with different causes
	const first = root.end(FIRST);
	const second = root.end(SECOND);

	// Then: both return `ended`, reporting the first cause
	assert(
		first === second && first === root.ended,
		"every end should return the lifetime's one ended signal",
	);

	assertEquals(
		first.poll(),
		Ready(Ok(FIRST)),
		"the report should carry the first cause",
	);
});

Deno.test("sync cleanups end synchronously; an async one leaves `ended` pending", async () => {
	// Given: one lifetime with a sync cleanup, another closing a 'db' asynchronously
	const sync = app();
	sync.defer(() => {});
	const db = app();
	let closed = false;
	db.defer(async () => {
		await Promise.resolve();
		closed = true;
	});

	// When: both end
	const syncEnd = sync.end("done");
	const dbEnd = db.end("done");

	// Then: the sync one has ended; the db one ends once closed
	assert(
		syncEnd.poll().isReady(),
		"a sync teardown should have ended when end returns",
	);

	assert(
		dbEnd.poll().isPending(),
		"an async teardown should leave ended pending",
	);

	assert(
		(await dbEnd.wait()).isOk() && closed,
		"an async teardown should end cleanly once the db is closed",
	);
});

Deno.test("an async cleanup is awaited before the next entry runs", async () => {
	// Given: an async cleanup above a sync one
	const root = app();
	const order: string[] = [];
	root.defer(() => void order.push("sync, acquired first"));
	root.defer(async () => {
		await Promise.resolve();
		order.push("async, acquired last");
	});

	// When: it ends
	await root.end("done").wait();

	// Then: the sync one waited for the async one
	assertEquals(
		order,
		["async, acquired last", "sync, acquired first"],
		"the next cleanup should wait for the async one above it",
	);
});

Deno.test("every cleanup runs and receives the cause; a throw is a Panic in the report", () => {
	// Given: three cleanups, the middle one throwing
	/** Why the lifetime ends. */
	const CAUSE = "canceled";

	/** Why the middle cleanup throws. */
	const SOCKET_CLOSED = "socket already closed";

	const { panics, reported } = recordingPanics();
	const root = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const ran: string[] = [];
	root.defer((cause) => void ran.push(`first: ${cause}`));
	root.defer(() => {
		throw new Error(SOCKET_CLOSED);
	});
	root.defer((cause) => void ran.push(`third: ${cause}`));

	// When: it ends
	const polled = root.end(CAUSE).poll();

	// Then: all ran, LIFO, with the cause; the report is Err with one Panic, reported once
	assertEquals(
		ran,
		[`third: ${CAUSE}`, `first: ${CAUSE}`],
		"every other cleanup should still run, last in first out, with the cause",
	);
	const report = polled.expectReady("a sync teardown should end at once");

	assert(report.isErr(), "a throwing cleanup should make the report Err");

	assertEquals(
		report.unwrapErr().cause,
		CAUSE,
		"the failure should carry the cause",
	);

	assertEquals(
		report.unwrapErr().panics[0]?.name,
		"Panic (CleanupFailed)",
		"the throw should become a CleanupFailed panic",
	);

	assertEquals(
		report.unwrapErr().panics[0]?.message,
		`Error: ${SOCKET_CLOSED}`,
		"the panic's message should be the thrown error's name and message",
	);

	assertEquals(reported.length, 1, "the hook should see the throw once");
});

Deno.test("a rejecting cleanup is a Panic in the report, kept as is when it is one", async () => {
	// Given: one cleanup rejecting with an Error, one rejecting with a Panic
	/** Why the first-acquired cleanup rejects. */
	const TIMED_OUT = "timed out";

	const root = app();
	const own = new Panic({ name: "Mine", message: "already a panic", cause: 1 });
	root.defer(() => Promise.reject(new Error(TIMED_OUT)));
	root.defer(() => Promise.reject(own));

	// When: it ends
	const report = await root.end("done").wait();

	// Then: both panics, in run order; the Panic is the same object
	assert(report.isErr(), "a rejecting cleanup should make the report Err");
	const [first, second] = report.unwrapErr().panics;

	assert(first === own, "a rejection with a Panic should keep that Panic");

	assertEquals(
		second?.name,
		"Panic (CleanupFailed)",
		"a rejection with an Error should become a CleanupFailed panic",
	);

	assertEquals(
		second?.message,
		`Error: ${TIMED_OUT}`,
		"the panic's message should be the rejected error's name and message",
	);
});

Deno.test("registering after the end runs at once and says so; during the end joins the pass", async () => {
	// Given: one ended lifetime, and one whose cleanup registers another mid-teardown
	/** Why both lifetimes end. */
	const CAUSE = "done";

	const ended = app();
	ended.end(CAUSE);
	const ending = app();
	const ran: string[] = [];
	let during: Option<string> = None();
	ending.defer(() => {
		const registration = ending.defer(
			() => void ran.push("registered mid-teardown"),
		);
		during = Some(
			enumMini.isolate(registration, "DuringEnd") ? "DuringEnd" : "other",
		);
		ran.push("outer");
	});

	// When: a cleanup is registered late on the first, and the second ends
	const late = ended.defer((cause) => void ran.push(`late: ${cause}`));
	ending.end(CAUSE);

	// Then: the late one already ran; the mid-teardown one ran in the same pass
	assert(
		enumMini.isolate(late, "AfterEnd"),
		"a cleanup registered after the end should be AfterEnd",
	);

	assertEquals(
		await enumMini.union(late).wait(),
		Ok(undefined),
		"a late cleanup that succeeds should settle Ok",
	);

	assertEquals(
		during,
		Some("DuringEnd"),
		"a cleanup registered mid-teardown should be DuringEnd",
	);

	assertEquals(
		ran,
		[`late: ${CAUSE}`, "outer", "registered mid-teardown"],
		"the late cleanup should run at once, and the mid-teardown one in the same pass",
	);
});

Deno.test("a cleanup registered after the end that throws reports it in AfterEnd", async () => {
	// Given: an ended lifetime
	/** Why the late cleanup throws. */
	const TOO_LATE = "too late";

	const root = app();
	root.end("done");

	// When: a throwing cleanup is registered
	const late = root.defer(() => {
		throw new Error(TOO_LATE);
	});

	// Then: its panic comes back in the vow
	assert(
		enumMini.isolate(late, "AfterEnd"),
		"a cleanup registered after the end should be AfterEnd",
	);
	const ran = await enumMini.union(late).wait();

	assert(ran.isErr(), "a late cleanup that throws should settle Err");

	assertEquals(
		ran.unwrapErr().message,
		`Error: ${TOO_LATE}`,
		"the vow should carry the late cleanup's panic",
	);
});

Deno.test("unregistering removes a cleanup only while Alive", () => {
	// Given: two registered cleanups
	const root = app();
	const ran: string[] = [];
	const first = root.defer(() => void ran.push("first"));
	const second = root.defer(() => void ran.push("second"));
	const unregister = (registration: typeof first): boolean => {
		return enumMini.match(registration)({
			Registered: (stop) => stop(),
			DuringEnd: () => false,
			AfterEnd: () => false,
		});
	};

	// When: the first is unregistered twice, then it ends, then the second is unregistered
	const removed = unregister(first);
	const again = unregister(first);
	root.end("done");
	const afterEnd = unregister(second);

	// Then: only the first unregister removed anything
	assertEquals(
		[removed, again, afterEnd],
		[true, false, false],
		"only the first unregister while alive should remove anything",
	);

	assertEquals(
		ran,
		["second"],
		"an unregistered cleanup should not run at the end",
	);
});

Deno.test("each transition is a DispatchSignal: ending carries the cause, ended the report", () => {
	// Given: a lifetime with a cleanup, observers of both transitions, and a platform signal
	/** Why the lifetime ends. */
	const CAUSE = "canceled";

	const root = app();
	const heard: string[] = [];
	root.defer(() => void heard.push("cleanup"));
	root.ending.whenDispatched((cause) => void heard.push(`ending: ${cause}`));
	root.ended.whenDispatched(
		(report) => void heard.push(`ended: ${report.isOk()}`),
	);
	const forFetch = root.ending.toAbortSignal();

	// When: it's canceled
	root.end(CAUSE);

	// Then: ending before teardown, ended after it; the AbortSignal carries the cause
	assertEquals(
		heard,
		[`ending: ${CAUSE}`, "cleanup", "ended: true"],
		"ending should dispatch the cause before teardown, and ended the report after it",
	);

	assertEquals(
		forFetch.reason,
		CAUSE,
		"the AbortSignal should abort with the cause",
	);
});

Deno.test("a child can map its parent's cause into its own, produced only when the end reaches it", () => {
	// Given: a request lifetime whose cause type differs from the app's
	/** Why the app ends. */
	const CAUSE = "shutdown";

	type RequestCause =
		| { readonly kind: "served" }
		| { readonly kind: "aborted"; readonly because: Cause };
	// {}
	const root = app();
	let produced = 0;
	const request = root.child({
		value: { path: "/" },
		fromParent: (because): RequestCause => {
			produced++;
			return { kind: "aborted", because };
		},
	});
	const beforeEnd = produced;

	// When: the app shuts down
	root.end(CAUSE);

	// Then: the child ended with its own cause, produced at that moment
	assertEquals(
		beforeEnd,
		0,
		"the child's cause should not be produced before the end reaches it",
	);

	assertEquals(
		request.ending.poll(),
		Ready({ kind: "aborted", because: CAUSE }),
		"the child should end with its own cause, mapped from the parent's",
	);
});

Deno.test("a child that ends on its own keeps its cause and leaves its owner", () => {
	// Given: a mapped child
	/** The cause the child ends with by itself. */
	const OWN_CAUSE = "finished";

	const root = app();
	let mapped = 0;
	const job = root.child({
		value: 1,
		fromParent: (): "parent gone" | "finished" => {
			mapped++;
			return "parent gone";
		},
	});

	// When: the child finishes by itself, then the parent ends
	job.end(OWN_CAUSE);
	root.end("done");

	// Then: the child kept its own cause, and the parent no longer reached it
	assertEquals(
		job.ending.poll(),
		Ready(OWN_CAUSE),
		"a child that ended by itself should keep its own cause",
	);

	assertEquals(
		mapped,
		0,
		"the parent's end should no longer reach a child that left it",
	);
});

Deno.test("a child's failed cleanups are in its parent's report", () => {
	// Given: a child whose cleanup throws
	/** Why the child's cleanup throws. */
	const CHILD_FAILED = "child cleanup failed";

	const root = app();
	root.child({ value: 1 }).defer(() => {
		throw new Error(CHILD_FAILED);
	});

	// When: the parent ends
	root.end("done");
	const report = reportOf(root);

	// Then: the parent's report carries the child's panic
	assert(
		report.isErr(),
		"a child's failed cleanup should make the parent's report Err",
	);

	assertEquals(
		report.unwrapErr().panics.map((panic) => panic.message),
		[`Error: ${CHILD_FAILED}`],
		"the parent's report should carry the child's panic",
	);
});

Deno.test("a fromParent that throws is a Panic in the parent's report", () => {
	// Given: a child whose cause mapping throws
	const root = app();
	root.child({
		value: 1,
		fromParent: (): string => {
			throw new Error("no mapping");
		},
	});

	// When: the parent ends
	root.end("done");

	// Then: the mapping's throw is in the report
	const report = reportOf(root);

	assert(report.isErr(), "a throwing cause mapping should make the report Err");

	assertEquals(
		report.unwrapErr().panics[0]?.name,
		"Panic (CauseMappingFailed)",
		"the mapping's throw should become a CauseMappingFailed panic",
	);
});

Deno.test("a fromParent that throws releases the child: Alive, a root again, adoptable and endable", () => {
	// Given: a child whose cause mapping throws, under a root with a dispose cause
	/** The cause the child's new owner ends it with. */
	const NEW_OWNER_CAUSE = "adopted, then ended";

	const { panics } = recordingPanics();
	const root = app();
	const orphan = root.child({
		value: 1,
		fromParent: (): string => {
			throw new Error("no mapping");
		},
	});
	const closed: string[] = [];
	orphan.defer((cause) => void closed.push(cause));

	// When: the root ends, then another lifetime adopts the child and ends
	root.end("done");
	const aliveAfterRoot = enumMini.isolate(orphan.phase(), "Alive");
	const disposeThrown = assertThrows(
		() => orphan[Symbol.dispose](),
		"disposing a released child should throw",
	);
	const next = new Lifetime<undefined, string>({ value: undefined, panics });
	const adoption = next.adopt({ child: orphan });
	next.end(NEW_OWNER_CAUSE);

	// Then: it outlived the root with no owner left, so it had no dispose
	// cause and was adoptable; its new owner ended it
	assert(aliveAfterRoot, "the released child should outlive the root");

	assert(
		disposeThrown instanceof Panic &&
			disposeThrown.name === "Panic (lifetime/NoDisposeCause)",
		"a released child should have no dispose cause left",
	);

	assert(
		enumMini.isolate(adoption, "Adopted"),
		"a released child should be adoptable",
	);

	assertEquals(
		closed,
		[NEW_OWNER_CAUSE],
		"the child's new owner should end it, with its own cause",
	);
});

Deno.test("you can build lifetimes yourself: a new Lifetime is a root until adopted", () => {
	// Given: hand-built lifetimes
	const { panics } = recordingPanics();
	const parent = new Lifetime<string, Cause>({ value: "parent", panics });
	const child = new Lifetime<string, Cause>({ value: "child", panics });
	const other = new Lifetime<string, Cause>({ value: "other", panics });
	const grandchild = new Lifetime<string, Cause>({ value: "grand", panics });

	// When: they're wired up, including mistakes
	const adopted = parent.adopt({ child });
	const twice = other.adopt({ child });
	const cycle = child.adopt({ child: parent });
	const self = parent.adopt({ child: parent });
	child.adopt({ child: grandchild });
	const deepCycle = grandchild.adopt({ child: parent });

	// Then: one owner each, and no cycles, however deep
	assert(
		enumMini.isolate(adopted, "Adopted"),
		"a new lifetime should be adoptable",
	);

	assert(
		enumMini.isolate(twice, "AlreadyOwned"),
		"a lifetime should have one owner at most",
	);

	assert(
		enumMini.isolate(cycle, "WouldCycle"),
		"adopting one's own owner should be refused as a cycle",
	);

	assert(
		enumMini.isolate(self, "WouldCycle"),
		"adopting oneself should be refused as a cycle",
	);

	assert(
		enumMini.isolate(deepCycle, "WouldCycle"),
		"adopting an owner several levels up should be refused as a cycle",
	);
});

Deno.test("adopting into an ending parent ends the child at once; adopting an ended child does nothing", () => {
	// Given: an ended parent, a live child, and an ended child
	/** Why the parent ended. */
	const CAUSE = "shutdown";

	const { panics } = recordingPanics();
	const parent = app();
	parent.end(CAUSE);
	const live = new Lifetime<number, Cause>({ value: 1, panics });
	const gone = new Lifetime<number, Cause>({ value: 2, panics });
	gone.end("done");

	// When: each is adopted
	const intoEnded = parent.adopt({ child: live });
	const ofEnded = app().adopt({ child: gone });

	// Then: born dead, never leaked; and nothing to own
	assert(
		enumMini.isolate(intoEnded, "ParentEnded"),
		"adopting into an ended parent should say the parent ended",
	);

	assertEquals(
		live.ending.poll(),
		Ready(CAUSE),
		"a child adopted into an ended parent should end at once, with the parent's cause",
	);

	assert(
		enumMini.isolate(ofEnded, "ChildEnded"),
		"adopting an ended child should say the child ended",
	);
});

Deno.test("adopting during the parent's teardown ends the child with the mapped cause", () => {
	// Given: a parent whose cleanup adopts a child while it ends
	/** Why the parent ends. */
	const CAUSE = "canceled";

	const { panics } = recordingPanics();
	const parent = app();
	const late = new Lifetime<number, string>({ value: 1, panics });
	let adoption = "";
	parent.defer(() => {
		const result = parent.adopt({
			child: late,
			fromParent: (cause) => `late: ${cause}`,
		});
		adoption = enumMini.isolate(result, "ParentEnded")
			? "ParentEnded"
			: "other";
	});

	// When: the parent ends
	parent.end(CAUSE);

	// Then: the child was born dead, with the mapped cause
	assertEquals(
		adoption,
		"ParentEnded",
		"adopting during the parent's teardown should say the parent ended",
	);

	assertEquals(
		late.ending.poll(),
		Ready(`late: ${CAUSE}`),
		"the late child should end at once, with the cause mapped from the parent's",
	);
});

Deno.test("endWhen links a lifetime to outside signals; the first to dispatch decides", () => {
	// Given: a lifetime that ends on a timeout or a user's cancel
	/** The cause the user's cancel dispatches first. */
	const USER_CAUSE = "canceled";

	const { panics } = recordingPanics();
	const root = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const timeout = new DispatchController<Cause>({ panics });
	const user = new DispatchController<Cause>({ panics });
	root.endWhen(DispatchSignal.any([timeout.signal, user.signal]));

	// When: the user cancels, then the timeout fires
	user.dispatch(USER_CAUSE);
	timeout.dispatch("done");

	// Then: the user's cause won
	assertEquals(
		root.ending.poll(),
		Ready(USER_CAUSE),
		"the first signal to dispatch should decide the cause",
	);
});

Deno.test("endWhen's link is released by its Unsubscribe, or when the lifetime ends", () => {
	// Given: two lifetimes linked to the same signal, one unlinked, one ended
	/** The cause the second lifetime is ended with by hand. */
	const ENDED_CAUSE = "done";

	const { panics } = recordingPanics();
	const unlinked = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const ended = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const signal = new DispatchController<Cause>({ panics });
	const unlink = unlinked.endWhen(signal.signal);
	const release = ended.endWhen(signal.signal);

	// When: one is unlinked, the other ends, then the signal dispatches
	const wasLinked = unlink();
	ended.end(ENDED_CAUSE);
	const stillLinked = release();
	signal.dispatch("canceled");

	// Then: the unlinked one stays alive; the ended one had already let go
	assert(wasLinked, "a live link should report that it was unlinked");

	assert(!stillLinked, "ending a lifetime should release its link");

	assert(
		enumMini.isolate(unlinked.phase(), "Alive"),
		"an unlinked lifetime should ignore the signal",
	);

	assertEquals(
		ended.ending.poll(),
		Ready(ENDED_CAUSE),
		"the ended lifetime should keep the cause it ended with",
	);
});

Deno.test("`using` needs a dispose cause: its own, or one mapped from its owner's", () => {
	// Given: a root with no dispose cause, and a child adopted under one that has one
	const { panics } = recordingPanics();
	const bare = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const root = app();
	const request = root.child({
		value: 1,
		fromParent: (cause: Cause) => `request ${cause}`,
	});

	// When: each is disposed
	const thrown = assertThrows(
		() => bare[Symbol.dispose](),
		"disposing a root with no dispose cause should throw",
	);
	request[Symbol.dispose]();

	// Then: the bare root can't be; the child used the mapped "shutdown"
	assert(
		thrown instanceof Panic &&
			thrown.name === "Panic (lifetime/NoDisposeCause)",
		"a root with no dispose cause should panic with lifetime/NoDisposeCause",
	);

	const cause = readIssue(thrown.cause);

	assertEquals(
		cause?.code(),
		"lifetime/NoDisposeCause",
		"the panic's cause should be an issue of code lifetime/NoDisposeCause",
	);

	assertEquals(
		cause?.message(),
		"This lifetime has no dispose cause, so `using` can't end it.",
		"the issue should say why `using` can't end it",
	);

	assertEquals(
		cause?.hint(),
		"Pass it a disposeCause, or adopt it into a parent that has one.",
		"the issue's hint should say how to give it a dispose cause",
	);

	assertEquals(
		cause?.value(),
		{ lifetime: bare },
		"the issue should hold the lifetime that has no dispose cause",
	);

	assertEquals(
		request.ending.poll(),
		Ready("request shutdown"),
		"the child should end with its owner's dispose cause, mapped",
	);
});

Deno.test("a child's dispose cause comes from its owner's owner, even when adopted before it", () => {
	// Given: a child adopted by a parent that has no dispose cause yet
	const { panics } = recordingPanics();
	const parent = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const child = parent.child({ value: 1 });
	const root = app();
	root.adopt({ child: parent });

	// When: the child is disposed
	child[Symbol.dispose]();

	// Then: it used the root's "shutdown", passed down through its parent
	assertEquals(
		child.ending.poll(),
		Ready("shutdown"),
		"the child should end with the root's dispose cause, passed down through its parent",
	);
});

Deno.test("disposing a lifetime that has already ended needs no dispose cause", () => {
	// Given: a root with no dispose cause, ended by hand
	/** The cause the root is ended with by hand. */
	const CAUSE = "done";

	const { panics } = recordingPanics();
	const bare = new Lifetime<undefined, Cause>({ value: undefined, panics });
	bare.end(CAUSE);

	// When: it's disposed
	bare[Symbol.dispose]();

	// Then: nothing panicked, and the first cause stands
	assertEquals(
		bare.ending.poll(),
		Ready(CAUSE),
		"disposing an ended lifetime should keep its first cause",
	);
});

Deno.test("`using` works for sync cleanups; an async one asks for `await using`", async () => {
	// Given: one lifetime with a sync cleanup, one with an async cleanup
	let syncReleased = false;
	{
		using root = app();
		root.defer(() => {
			syncReleased = true;
		});
	}
	const asyncRoot = app();
	asyncRoot.defer(() => Promise.resolve());

	// When: the async one is disposed synchronously
	const thrown = assertThrows(
		() => asyncRoot[Symbol.dispose](),
		"a sync dispose of an async cleanup should throw",
	);

	// Then: `using` released the sync one; the async one points at `await using`, which works
	assert(syncReleased, "`using` should release a sync cleanup");

	assert(
		thrown instanceof Panic &&
			thrown.name === "Panic (lifetime/AsyncCleanupUnderUsing)",
		"a sync dispose of an async cleanup should point at `await using`",
	);

	const cause = readIssue(thrown.cause);

	assertEquals(
		cause?.code(),
		"lifetime/AsyncCleanupUnderUsing",
		"the panic's cause should be an issue of code lifetime/AsyncCleanupUnderUsing",
	);

	assertEquals(
		cause?.message(),
		"A cleanup is async, so this lifetime needs `await using`, not `using`.",
		"the issue should point at `await using`",
	);

	assertEquals(
		cause?.hint(),
		"Its teardown still runs to the end: wait for the lifetime's `ended` to read its report.",
		"the issue's hint should say the teardown still runs, and where to read it",
	);

	assertEquals(
		cause?.value(),
		{ lifetime: asyncRoot },
		"the issue should hold the lifetime whose teardown is still running",
	);
	await asyncRoot.ended.wait();
	let asyncReleased = false;
	{
		await using db = app();
		db.defer(async () => {
			await Promise.resolve();
			asyncReleased = true;
		});
	}

	assert(asyncReleased, "`await using` should release an async cleanup");
});

Deno.test("only the `using` boundary throws: one panic as it is, several as one lifetime/CleanupsFailed panic", async () => {
	// Given: one lifetime with one failing cleanup, one with two
	/** Why the only cleanup of the first lifetime throws. */
	const ONLY = "only";

	/** Why the first-acquired cleanup of the second lifetime throws. */
	const ACQUIRED_FIRST = "acquired first, ran last";

	/** Why the last-acquired cleanup of the second lifetime throws. */
	const ACQUIRED_LAST = "acquired last, ran first";

	const one = app();
	one.defer(() => {
		throw new Error(ONLY);
	});
	const two = app();
	two.defer(() => {
		throw new Error(ACQUIRED_FIRST);
	});
	two.defer(() => {
		throw new Error(ACQUIRED_LAST);
	});

	// When: each is disposed
	const single = assertThrows(
		() => one[Symbol.dispose](),
		"disposing a lifetime whose cleanup failed should throw",
	);
	let several: unknown;
	try {
		await two[Symbol.asyncDispose]();
	} catch (thrown: unknown) {
		several = thrown;
	}

	// Then: the single panic is thrown as is; several are one panic whose issue holds them in the order they ran
	assert(
		single instanceof Panic && single.message === `Error: ${ONLY}`,
		"a single failure should be thrown as its own panic",
	);

	assert(
		several instanceof Panic &&
			several.name === "Panic (lifetime/CleanupsFailed)",
		"several failures should be thrown as one lifetime/CleanupsFailed panic",
	);

	assertEquals(
		several.message,
		"2 cleanups failed while the lifetime ended.",
		"the panic's message should count the failures",
	);
	const cause = readIssue(several.cause);

	assertEquals(
		cause?.code(),
		"lifetime/CleanupsFailed",
		"the panic's cause should be an issue of code lifetime/CleanupsFailed",
	);

	assertEquals(
		cause?.message(),
		"Several cleanups failed while the lifetime ended.",
		"the issue's message should say several cleanups failed",
	);
	const facts = cause?.value();

	assert(
		typeof facts === "object" &&
			facts !== null &&
			"panics" in facts &&
			Array.isArray(facts.panics),
		"the issue's value should hold the panics",
	);

	assertEquals(
		facts.panics.map((panic: unknown) => {
			return panic instanceof Panic ? panic.message : panic;
		}),
		[`Error: ${ACQUIRED_LAST}`, `Error: ${ACQUIRED_FIRST}`],
		"the panics should be in the order the cleanups ran: the last acquired first",
	);
});

/**
 * Whether the runtime defines the symbols `using` and `await using` call;
 * a lifetime installs its disposers only where it does.
 */
const NO_DISPOSAL_SYMBOLS =
	typeof Symbol.dispose !== "symbol" || typeof Symbol.asyncDispose !== "symbol";

/**
 * What the language threw: its own `SuppressedError` over a body's throw,
 * read by name and fields, since a downleveled `using` builds its own.
 */
function suppressedParts(thrown: unknown): {
	readonly error: unknown;
	readonly suppressed: unknown;
} {
	assert(
		thrown instanceof Error && thrown.name === "SuppressedError",
		"a body's throw and a disposal's should be combined in a SuppressedError",
	);
	return {
		error: Reflect.get(thrown, "error"),
		suppressed: Reflect.get(thrown, "suppressed"),
	};
}

Deno.test({
	name: "when a `using` body throws too, the language's SuppressedError holds the boundary's panic over the body's throw",
	ignore: NO_DISPOSAL_SYMBOLS,
	fn: async (t) => {
		// Given: why the body and each cleanup throw
		/** Why the body throws. */
		const BODY = "request handler failed";

		/** Why the first-acquired cleanup throws. */
		const ACQUIRED_FIRST = "socket already closed";

		/** Why the last-acquired cleanup throws. */
		const ACQUIRED_LAST = "disk full";

		const bodyError = new Error(BODY);

		await t.step("sync `using`, one failing cleanup", () => {
			// Given: a scope whose cleanup throws, and whose body throws
			let thrown: unknown;

			// When: the scope exits
			try {
				using scope = app();
				scope.defer(() => {
					throw new Error(ACQUIRED_FIRST);
				});
				throw bodyError;
			} catch (caught: unknown) {
				thrown = caught;
			}

			// Then: the error is the cleanup's panic; the body's throw is suppressed
			const { error, suppressed } = suppressedParts(thrown);

			assert(
				error instanceof Panic && error.message === `Error: ${ACQUIRED_FIRST}`,
				"the SuppressedError's error should be the cleanup's own panic",
			);

			assertEquals(
				suppressed,
				bodyError,
				"the SuppressedError should suppress the body's throw",
			);
		});

		await t.step("`await using`, two failing cleanups", async () => {
			// Given: a scope with two cleanups that throw, and a body that throws
			let thrown: unknown;

			// When: the scope exits
			try {
				await using scope = app();
				scope.defer(() => {
					throw new Error(ACQUIRED_FIRST);
				});
				scope.defer(() => {
					throw new Error(ACQUIRED_LAST);
				});
				throw bodyError;
			} catch (caught: unknown) {
				thrown = caught;
			}

			// Then: the error is the one lifetime/CleanupsFailed panic; the body's throw is suppressed
			const { error, suppressed } = suppressedParts(thrown);

			assert(
				error instanceof Panic &&
					error.name === "Panic (lifetime/CleanupsFailed)",
				"the SuppressedError's error should be the lifetime/CleanupsFailed panic",
			);

			assertEquals(
				suppressed,
				bodyError,
				"the SuppressedError should suppress the body's throw",
			);
		});
	},
});

Deno.test("Lifetime is invariant in its cause, since end takes a C", () => {
	// Given: lifetimes of a narrow and a wide cause
	const { panics } = recordingPanics();
	const narrow = new Lifetime<undefined, "done">({ value: undefined, panics });
	const wide = new Lifetime<undefined, string>({ value: undefined, panics });

	// When: each is used where the other is expected
	// @ts-expect-error: end would accept causes the narrow lifetime can't handle
	const widened: Lifetime<undefined, string> = narrow;
	// @ts-expect-error: ending would dispatch causes a narrow reader doesn't expect
	const narrowed: Lifetime<undefined, "done"> = wide;

	// Then: the type checker refused both (the runtime values are unchanged)
	assert(
		widened === narrow && narrowed === wide,
		"the refused assignments should leave the runtime values unchanged",
	);
});

/** A database connection, the value a lifetime holds in the void-default tests. */
interface Db {
	readonly port: number;
}

Deno.test("a plain Lifetime holds nothing and ends with end()", () => {
	// Given: a plain lifetime, its value and cause both void by default
	const { panics } = recordingPanics();
	const scope: Lifetime = new Lifetime({ value: undefined, panics });
	const heard: unknown[] = [];
	scope.defer((cause) => {
		heard.push(cause);
	});

	// When: it ends with no argument
	const ended = scope.end();

	// Then: it has ended, and its cleanup heard no cause
	assertEquals(
		ended.poll(),
		Ready(Ok(undefined)),
		"a plain lifetime should end cleanly with no cause",
	);

	assertEquals(
		heard,
		[undefined],
		"the cleanup should run once, with no cause",
	);
});

Deno.test("a Lifetime<Db> holds a value and ends with end()", () => {
	// Given: a lifetime holding a connection, its cause void by default
	/** The port the connection listens on. */
	const PORT = 5432;

	const { panics } = recordingPanics();
	const db: Lifetime<Db> = new Lifetime({ value: { port: PORT }, panics });

	// When: its value is read, then it ends with no argument
	const port = db.with((conn) => conn.port);
	db.end();

	// Then: the value was there while alive, and gone once ended
	assertEquals(port, Some(PORT), "the value should be readable while alive");

	assertEquals(
		db.value(),
		None(),
		"the value should be gone once the lifetime ends",
	);
});

Deno.test("a Lifetime<Db, string> still requires its cause", () => {
	// Given: a lifetime holding a connection, with a string cause
	/** The cause the lifetime ends with. */
	const CAUSE = "shutdown";

	const { panics } = recordingPanics();
	const db = new Lifetime<Db, string>({ value: { port: 5432 }, panics });

	// When: an end without a cause is written, but never run
	const endWithoutCause = (): void => {
		// @ts-expect-error: a string cause can't be left out
		db.end();
	};
	db.end(CAUSE);

	// Then: the type checker refused it, and the explicit end carried the cause
	assert(
		typeof endWithoutCause === "function",
		"the refused call should stay unrun",
	);

	assertEquals(
		db.ended.poll(),
		Ready(Ok(CAUSE)),
		"the lifetime should end with the cause it was given",
	);
});

Deno.test("a Lifetime<Db, string> isn't a plain Lifetime", () => {
	// Given: a lifetime holding a connection, with a string cause
	const { panics } = recordingPanics();
	const db = new Lifetime<Db, string>({ value: { port: 5432 }, panics });

	// When: it's used where a plain lifetime is expected
	// @ts-expect-error: a plain Lifetime's end() would give it no cause, and Db isn't void
	const plain: Lifetime = db;

	// Then: the type checker refused it (the runtime value is unchanged)
	assert(
		Object.is(plain, db),
		"the refused assignment should leave the runtime value unchanged",
	);
});

Deno.test("a long synchronous teardown doesn't grow the stack", () => {
	// Given: a lifetime with many sync cleanups
	/** Enough sync cleanups to overflow a recursive teardown's stack. */
	const CLEANUPS = 50_000;

	const root = app();
	let ran = 0;
	for (let i = 0; i < CLEANUPS; i++) {
		root.defer(() => {
			ran++;
		});
	}

	// When: it ends
	root.end("done");
	const report = reportOf(root);

	// Then: every cleanup ran
	assertEquals(ran, CLEANUPS, "every cleanup should run");

	assert(report.isOk(), "a long teardown should end cleanly");
});

Deno.test("a child that ends on its own still holds up its parent's end until its async teardown finishes", async () => {
	// Given: a child that ends on its own, with an async cleanup
	const root = app();
	const order: string[] = [];
	root.defer(() => void order.push("parent cleanup"));
	const db = root.child({ value: "db" });
	db.defer(async () => {
		await Promise.resolve();
		await Promise.resolve();
		order.push("db closed");
	});

	// When: the child ends, then the parent ends while the child is still closing
	db.end("done");
	await root.end("shutdown").wait();
	order.push("parent ended");

	// Then: the parent waited for the child, in its stack position
	assertEquals(
		order,
		["db closed", "parent cleanup", "parent ended"],
		"the parent should wait for the child's teardown, in its stack position",
	);
});

Deno.test("a child that has finished ending on its own leaves no entry behind", () => {
	// Given: many children that each end on their own, synchronously
	/** How many children end on their own before the parent ends. */
	const CHILDREN = 1_000;

	/** Why the parent ends. */
	const CAUSE = "shutdown";

	const root = app();
	for (let i = 0; i < CHILDREN; i++) {
		root.child({ value: i }).end("done");
	}

	// When: the parent ends
	const polled = root.end(CAUSE).poll();

	// Then: it ended at once and cleanly, with nothing to wait for
	assertEquals(
		polled,
		Ready(Ok(CAUSE)),
		"the parent should end at once and cleanly, with nothing left to wait for",
	);
});

Deno.test("a child adopted while its parent is ending is ended at once, and awaited", async () => {
	// Given: a parent whose teardown adopts a child with an async cleanup
	/** Why the parent ends. */
	const CAUSE = "shutdown";

	const { panics } = recordingPanics();
	const root = app();
	const order: string[] = [];
	root.defer(() => void order.push("first acquired, last released"));
	const late = new Lifetime<undefined, Cause>({ value: undefined, panics });
	late.defer(async () => {
		await Promise.resolve();
		order.push("late child released");
	});
	root.defer(() => {
		root.adopt({ child: late });
	});

	// When: the parent ends
	const ended = root.end(CAUSE);
	const lateEnding = late.ending.poll();
	await ended.wait();

	// Then: the child started ending at once; the parent waited for it
	assertEquals(
		lateEnding,
		Ready(CAUSE),
		"a child adopted mid-teardown should start ending at once, with the parent's cause",
	);

	assertEquals(
		order,
		["late child released", "first acquired, last released"],
		"the parent should wait for the late child's teardown",
	);
});

Deno.test("a fromParent that throws while adopting into an ending parent is in its report; the child stays a root", () => {
	// Given: a parent whose teardown adopts a child with a throwing mapping
	const { panics, reported } = recordingPanics();
	const root = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const child = new Lifetime<number, string>({ value: 1, panics });
	root.defer(() => {
		root.adopt({
			child,
			fromParent: (): string => {
				throw new Error("no mapping");
			},
		});
	});

	// When: the parent ends
	root.end("done");

	// Then: the panic was reported and is in the report; the child is an Alive root
	const report = reportOf(root);

	assert(
		report.isErr(),
		"a throwing mapping should make the parent's report Err",
	);

	assertEquals(
		report.unwrapErr().panics[0]?.name,
		"Panic (CauseMappingFailed)",
		"the mapping's throw should become a CauseMappingFailed panic",
	);

	assertEquals(
		reported.length,
		1,
		"the hook should see the mapping's panic once",
	);

	assert(
		enumMini.isolate(child.phase(), "Alive"),
		"the child should stay alive",
	);
	const next = new Lifetime<undefined, string>({ value: undefined, panics });

	assert(
		enumMini.isolate(next.adopt({ child }), "Adopted"),
		"the child should stay a root, free to adopt",
	);
});

Deno.test("a fromParent that throws while adopting into an ended parent is reported, never thrown raw", () => {
	// Given: an ended parent and a live child
	const { panics, reported } = recordingPanics();
	const root = new Lifetime<undefined, Cause>({ value: undefined, panics });
	root.end("done");
	const child = new Lifetime<number, string>({ value: 1, panics });

	// When: the child is adopted with a throwing mapping
	const adoption = root.adopt({
		child,
		fromParent: (): string => {
			throw new Error("no mapping");
		},
	});

	// Then: no throw; the hook saw it; the child is still an Alive root
	assert(
		enumMini.isolate(adoption, "ParentEnded"),
		"adopting into an ended parent should say the parent ended",
	);

	assertEquals(
		reported.length,
		1,
		"the hook should see the mapping's panic once",
	);

	assert(
		enumMini.isolate(child.phase(), "Alive"),
		"the child should stay alive",
	);
});

Deno.test("a fromParent that throws while mapping a dispose cause surfaces a Panic and releases the child", () => {
	// Given: a child of a root with a dispose cause, mapped by a throwing fromParent
	/** Why the root ends. */
	const CAUSE = "shutdown";

	const { panics } = recordingPanics();
	const root = app();
	const child = root.child({
		value: 1,
		fromParent: (): string => {
			throw new Error("no mapping");
		},
	});

	// When: the child is disposed, then the root ends
	const thrown = assertThrows(
		() => child[Symbol.dispose](),
		"disposing through a throwing mapping should throw",
	);
	root.end(CAUSE);

	// Then: a Panic, not a raw Error; the child is a root the root's end didn't reach
	assert(
		thrown instanceof Panic && thrown.name === "Panic (CauseMappingFailed)",
		"the mapping's throw should surface as a CauseMappingFailed panic, not a raw Error",
	);

	assert(
		enumMini.isolate(child.phase(), "Alive"),
		"the released child should stay alive",
	);

	assertEquals(
		reportOf(root),
		Ok(CAUSE),
		"the root's end should not reach the released child",
	);
	const next = new Lifetime<undefined, string>({ value: undefined, panics });

	assert(
		enumMini.isolate(next.adopt({ child }), "Adopted"),
		"the released child should be a root, free to adopt",
	);
});

Deno.test("disposing a lifetime that `end` already ended does nothing, even after failures", async () => {
	// Given: lifetimes whose teardown failed, ended by hand and handled there
	const sync = app();
	sync.defer(() => {
		throw new Error("handled by the caller of end");
	});
	sync.end("done");
	const handled = reportOf(sync);
	const async = app();
	async.defer(() => Promise.reject(new Error("handled too")));
	async.end("done");

	// When: each is disposed, twice
	sync[Symbol.dispose]();
	sync[Symbol.dispose]();
	await async[Symbol.asyncDispose]();
	await async[Symbol.asyncDispose]();

	// Then: nothing was thrown again; the reports are as end left them
	assert(handled.isErr(), "the sync report should stay as end left it");

	assert(
		reportOf(async).isErr(),
		"the async report should stay as end left it",
	);
});

Deno.test("disposing a lifetime whose async teardown is running does nothing under using, and awaits it under await using", async () => {
	// Given: a lifetime already ending, with an async cleanup
	const root = app();
	let closed = false;
	root.defer(async () => {
		await Promise.resolve();
		closed = true;
	});
	root.end("done");

	// When: it's disposed synchronously, then asynchronously
	root[Symbol.dispose]();
	const before = closed;
	await root[Symbol.asyncDispose]();

	// Then: the sync dispose didn't panic; the async one waited for the teardown
	assert(!before, "a sync dispose should not wait for the running teardown");

	assert(closed, "an async dispose should wait for the running teardown");
});

// --- Double faults: the panic hook throws while reporting ---

Deno.test("a double fault in a sync teardown drains the stack, then end rethrows it", () => {
	// Given: a lifetime under a throwing hook, with a throwing cleanup between two others
	const root = new Lifetime<undefined, Cause>({
		value: undefined,
		panics: brokenPanics(),
	});
	const ran: string[] = [];
	root.defer(() => void ran.push("first"));
	root.defer(() => {
		throw new Error("socket already closed");
	});
	root.defer(() => void ran.push("third"));

	// When: it ends
	const thrown = assertThrows(
		() => root.end("done"),
		"a sync double fault should escape end",
	);

	// Then: every cleanup ran and ended dispatched; end threw the hook failure, also in the report
	assert(
		hookFailureInfo(thrown).isSome(),
		"end should rethrow the hook failure",
	);

	assertEquals(
		ran,
		["third", "first"],
		"every other cleanup should still run before end rethrows",
	);
	const report = reportOf(root);

	assert(report.isErr(), "a double fault should make the report Err");

	assert(
		report.unwrapErr().panics[0] === thrown,
		"the report should carry the very panic end rethrew",
	);
});

Deno.test("a double fault in an ending listener is rethrown after the teardown, and reported", () => {
	// Given: a lifetime under a throwing hook, with a throwing ending listener
	const root = new Lifetime<undefined, Cause>({
		value: undefined,
		panics: brokenPanics(),
	});
	const ran: string[] = [];
	root.ending.whenDispatched(() => {
		throw new Error("listener bug");
	});
	root.defer(() => void ran.push("cleanup"));

	// When: it ends
	const thrown = assertThrows(
		() => root.end("done"),
		"a listener's double fault should escape end",
	);

	// Then: the cleanup still ran; the report carries the double fault
	assert(
		hookFailureInfo(thrown).isSome(),
		"end should rethrow the hook failure",
	);

	assertEquals(ran, ["cleanup"], "the cleanup should still run");
	const report = reportOf(root);

	assert(
		report.isErr() && report.unwrapErr().panics[0] === thrown,
		"the report should carry the listener's double fault",
	);
});

Deno.test("a double fault in an async continuation is never thrown: it is in the report", async () => {
	// Given: under a throwing hook, a sync throwing cleanup beneath a rejecting one
	const root = new Lifetime<undefined, Cause>({
		value: undefined,
		panics: brokenPanics(),
	});
	const rejected = new Error("rejected");
	const { promise, reject } = watchedRejection(rejected);
	root.defer(() => {
		throw new Error("runs after the await");
	});
	root.defer(() => promise);

	// When: it ends and the cleanup rejects; the double fault escaping the
	// rejection's callback is caught here, since nothing in a program holds it
	const ended = root.end("done");
	const escaped = escapedFrom(promise);
	reject();
	const report = await ended.wait();

	// Then: end returned normally; the rejection is the cleanup's own panic,
	// the sync throw after it is a hook failure, and the hook's failure escaped
	assert(report.isErr(), "the failed teardown should make the report Err");
	const { panics } = report.unwrapErr();

	assertEquals(
		panics.length,
		2,
		"the report should hold both cleanups' panics",
	);

	assertEquals(
		panics[0]?.cause,
		rejected,
		"the rejection should be the cleanup's own panic",
	);

	assert(
		hookFailureInfo(panics[1]).isSome(),
		"the sync throw after the await should be a hook failure",
	);

	assert(
		hookFailureInfo(await escaped).isSome(),
		"the hook's failure should escape the rejection's callback",
	);
});

Deno.test("a child's sync double fault reaches its parent's end", () => {
	// Given: under a throwing hook, a parent with a child whose cleanup throws
	const panics = brokenPanics();
	const root = new Lifetime<undefined, Cause>({ value: undefined, panics });
	const ran: string[] = [];
	root.defer(() => void ran.push("parent cleanup"));
	root.child({ value: 1 }).defer(() => {
		throw new Error("child cleanup failed");
	});

	// When: the parent ends
	const thrown = assertThrows(
		() => root.end("done"),
		Panic,
		undefined,
		"a child's sync double fault should escape the parent's end",
	);

	// Then: the parent drained, rethrew, and its report carries the child's panic once
	assert(
		hookFailureInfo(thrown).isSome(),
		"the parent's end should rethrow the hook failure",
	);

	assertEquals(
		ran,
		["parent cleanup"],
		"the parent should drain its stack before rethrowing",
	);
	const report = reportOf(root);

	assert(report.isErr(), "the child's double fault should make the report Err");

	assertEquals(
		report.unwrapErr().panics,
		[thrown],
		"the parent's report should carry the child's panic once",
	);
});

Deno.test("a cleanup registered after the end rethrows its sync double fault", () => {
	// Given: an ended lifetime under a throwing hook
	const root = new Lifetime<undefined, Cause>({
		value: undefined,
		panics: brokenPanics(),
	});
	root.end("done");

	// When: a throwing cleanup is registered
	const thrown = assertThrows(() => {
		root.defer(() => {
			throw new Error("too late");
		});
	}, "a late cleanup's sync double fault should escape defer");

	// Then: the double fault propagates, as a late dispatch listener's does
	assert(
		hookFailureInfo(thrown).isSome(),
		"defer should rethrow the hook failure",
	);
});
