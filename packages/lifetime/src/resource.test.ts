import * as enumMini from "@sekhmet/enum/core/mini";
import { Some } from "@sekhmet/enum/option";
import { issue, readIssue } from "@sekhmet/issue/issue";
import {
	definePanicRuntime,
	hookFailureInfo,
	Panic,
	type PanicRuntime,
} from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Lifetime,
	Resource,
	type SetupEnd,
	setupTeardownFailedInfo,
} from "@/mod.ts";

type Cause = "done" | "cancelled" | "shutdown";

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

/**
 * What escaped the last callback chained onto `promise`: the boundary's, at
 * the end of the chain of first `then`s (start wraps init's rejection in a
 * `then` of its own before the boundary adopts it).
 */
function escapedFrom(promise: WatchedPromise<unknown>): Promise<unknown> {
	let callback = promise.derived[0];

	assert(callback !== undefined, "the boundary should have called then");
	while (callback instanceof WatchedPromise && callback.derived[0]) {
		callback = callback.derived[0];
	}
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

/** A settled vow's value (the examples with a sync init). */
function settled<T>(vow: Vow<T>): T {
	const current = vow.value();

	assert(current.isSome(), "a vow read at once should already have settled");
	return current.unwrap();
}

/** Renders why a setup was torn down, for logs. */
function show(end: SetupEnd<Cause>): string {
	return enumMini.match(end)({
		Ended: (cause) => `ended: ${cause}`,
		InitPanicked: (panic) => `init panicked: ${panic.message}`,
	});
}

Deno.test("a sync init gives a lifetime at once; deinit runs on end, before what init deferred", () => {
	// Given: a database resource whose init defers a cleanup of its own
	/** The database the resource opens. */
	const URL = "postgres://a";

	/** Why the database's lifetime ends. */
	const CAUSE = "done";

	const { panics } = recordingPanics();
	const log: string[] = [];
	const database = new Resource<string, { readonly url: string }, Cause>({
		init: (url, setup) => {
			log.push(`open ${url}`);
			setup.defer((cause) => void log.push(`setup cleanup: ${show(cause)}`));
			return { url };
		},
		deinit: (client, cause) => void log.push(`close ${client.url}: ${cause}`),
	});

	// When: it's started, used and ended
	const starting = database.start({ input: URL, panics });
	const db = settled(starting).unwrap();
	const url = db.with((client) => client.url);
	db.end(CAUSE);

	// Then: it settled synchronously; open, then deinit with the cause, then init's own cleanup
	assertEquals(
		url,
		Some(URL),
		"a lifetime started by a sync init should hold init's value at once",
	);

	assertEquals(
		log,
		[`open ${URL}`, `close ${URL}: ${CAUSE}`, `setup cleanup: ended: ${CAUSE}`],
		"deinit should run with the cause on end, before the cleanup init deferred",
	);
});

Deno.test("an async init settles later, and `await using` tears it down", async () => {
	// Given: a resource whose init awaits a connection
	/** The pool's size, the resource's input. */
	const SIZE = 4;

	/** The cause `await using` ends the pool with. */
	const DISPOSE_CAUSE = "shutdown";

	const { panics } = recordingPanics();
	const log: string[] = [];
	const pool = new Resource<number, { readonly size: number }, Cause>({
		init: async (size) => {
			await Promise.resolve();
			log.push(`open pool of ${size}`);
			return { size };
		},
		deinit: async (_pool, cause) => {
			await Promise.resolve();
			log.push(`drain pool: ${cause}`);
		},
	});

	// When: it's started and used under `await using`
	const starting = pool.start({
		input: SIZE,
		panics,
		disposeCause: DISPOSE_CAUSE,
	});
	const pendingAtFirst = !starting.isResolved();
	{
		await using connections = (await starting.wait()).unwrap();
		connections.with((p) => void log.push(`size ${p.size}`));
	}

	// Then: pending until init finished; drained on scope exit
	assert(pendingAtFirst, "an async init's start should be pending at first");

	assertEquals(
		log,
		[`open pool of ${SIZE}`, `size ${SIZE}`, `drain pool: ${DISPOSE_CAUSE}`],
		"the pool should open, be used, then drain with the dispose cause on scope exit",
	);
});

Deno.test("start settles a Vow of an Outcome of the lifetime", () => {
	// Given: a resource
	const { panics } = recordingPanics();
	const plain = new Resource<string, string, Cause>({
		init: (input) => input,
		deinit: () => {},
	});

	// When: it's started
	const starting = plain.start({ input: "a", panics });

	// Then: Ok of a lifetime, or Panicked of an unknown payload
	assertType<IsExact<typeof starting, Vow<Outcome<Lifetime<string, Cause>>>>>(
		true,
	);
	settled(starting).unwrap().end("done");
});

Deno.test("an init that panics settles Panicked, after releasing what it had acquired", async () => {
	// Given: a resource whose init acquires something, then throws (sync) or rejects (async)
	/** Why the sync init throws. */
	const HANDSHAKE_FAILED = "handshake failed";

	/** Why the async init rejects. */
	const TIMED_OUT = "timed out";

	const { panics, reported } = recordingPanics();
	const released: string[] = [];
	const flaky = new Resource<"sync" | "async", never, Cause>({
		init: (mode, setup) => {
			setup.defer((cause) => void released.push(`${mode}: ${show(cause)}`));
			if (mode === "sync") {
				throw new Error(HANDSHAKE_FAILED);
			}
			return Promise.reject(new Error(TIMED_OUT));
		},
		deinit: () => {},
	});

	// When: both are started
	const syncResult = settled(flaky.start({ input: "sync", panics }));
	const asyncResult = await flaky.start({ input: "async", panics }).wait();

	// Then: both are Panicked with a Panic, reported to the hook; init's acquisitions learned why they were released
	assert(
		syncResult.isPanicked() && asyncResult.isPanicked(),
		"an init that throws or rejects should settle Panicked",
	);
	const [syncPanic, asyncPanic] = [syncResult, asyncResult].map((result) => {
		return result.unwrapPanicked();
	});

	assert(
		syncPanic instanceof Panic && asyncPanic instanceof Panic,
		"a panicked init's payload should be a Panic",
	);

	assertEquals(
		syncPanic.name,
		"Panic (InitFailed)",
		"init's throw should be wrapped as an InitFailed panic",
	);

	assertEquals(
		released,
		[
			`sync: init panicked: Error: ${HANDSHAKE_FAILED}`,
			`async: init panicked: Error: ${TIMED_OUT}`,
		],
		"what init acquired should be released, learning that init panicked and why",
	);

	assertEquals(
		reported.length,
		2,
		"the hook should see each init's panic once",
	);
});

Deno.test("an init's async setup teardown is awaited before start settles as Panicked", async () => {
	// Given: an init that acquires something released asynchronously, then throws
	const { panics } = recordingPanics();
	let released = false;
	const flaky = new Resource<undefined, never, Cause>({
		init: (_input, setup) => {
			setup.defer(async () => {
				await Promise.resolve();
				released = true;
			});
			throw new Error("handshake failed");
		},
		deinit: () => {},
	});

	// When: it's started
	const starting = flaky.start({ input: undefined, panics });
	const pendingAtFirst = !starting.isResolved();
	const result = await starting.wait();

	// Then: Panicked only once setup was released
	assert(
		pendingAtFirst,
		"start should wait for setup's async teardown before settling",
	);

	assert(
		result.isPanicked() && released,
		"start should settle Panicked only once setup was released",
	);
});

Deno.test("an init panic whose setup teardown fails too settles both in one payload, each reported once", async () => {
	// Given: a resource whose init acquires something that fails to release, then throws (sync) or rejects (async)
	/** Why the first-acquired cleanup rejects. */
	const TEMP_DIR_GONE = "temp dir already gone";

	/** Why the last-acquired cleanup throws. */
	const LOCK_RELEASED = "lock already released";

	/** Why the sync init throws. */
	const HANDSHAKE_FAILED = "handshake failed";

	/** Why the async init rejects. */
	const TIMED_OUT = "timed out";

	const { panics, reported } = recordingPanics();
	const flaky = new Resource<"sync" | "async", never, Cause>({
		init: (mode, setup) => {
			setup.defer(() => {
				return Promise.reject(new Error(`${mode}: ${TEMP_DIR_GONE}`));
			});
			setup.defer(() => {
				throw new Error(`${mode}: ${LOCK_RELEASED}`);
			});
			if (mode === "sync") {
				throw new Error(HANDSHAKE_FAILED);
			}
			return Promise.reject(new Error(TIMED_OUT));
		},
		deinit: () => {},
	});

	// When: both are started
	const results = [
		await flaky.start({ input: "sync", panics }).wait(),
		await flaky.start({ input: "async", panics }).wait(),
	];

	// Then: each payload carries init's panic and setup's failures, in run
	// order; the hook saw each original panic once, and never the carrier
	const carried = results.map((result) => {
		assert(result.isPanicked(), "a panicked init should settle Panicked");
		const failure = result.unwrapPanicked();

		const { init, teardown } = setupTeardownFailedInfo(failure).expect(
			"a failed setup teardown should make the payload a SetupTeardownFailed carrier",
		);

		assertInstanceOf(failure, Panic, "the carrier should be a Panic");

		assertEquals(
			failure.name,
			"Panic (lifetime/SetupTeardownFailed)",
			"the carrier should be named after its issue's code",
		);

		assertEquals(
			readIssue(failure.cause)?.message(),
			"A resource's init panicked, and tearing its setup down failed too.",
			"the issue should say init and its setup's teardown both failed",
		);
		return [init.message, ...teardown.map((panic) => panic.message)];
	});

	assertEquals(
		carried,
		[
			[
				`Error: ${HANDSHAKE_FAILED}`,
				`Error: sync: ${LOCK_RELEASED}`,
				`Error: sync: ${TEMP_DIR_GONE}`,
			],
			[
				`Error: ${TIMED_OUT}`,
				`Error: async: ${LOCK_RELEASED}`,
				`Error: async: ${TEMP_DIR_GONE}`,
			],
		],
		"each carrier should hold init's panic, then setup's failures in run order",
	);

	assertEquals(
		reported.length,
		6,
		"the hook should see each original panic once: two inits' and four cleanups'",
	);

	assert(
		!reported.some((payload) => setupTeardownFailedInfo(payload).isSome()),
		"the hook should never see the carrier",
	);
});

Deno.test("setupTeardownFailedInfo reads a panic by its issue's code and the facts' shape", () => {
	/** The code a setup teardown failure's issue carries. */
	const CODE = "lifetime/SetupTeardownFailed";

	// Given: init's panic, and panics whose causes have the code with the right facts, the wrong facts, or another code
	const init = new Panic({ message: "handshake failed", cause: null });
	const carrier = (value: unknown, code: string = CODE): Panic<unknown> => {
		return new Panic({
			message: "",
			cause: issue({ code, message: "", value }),
		});
	};

	// When: each is checked
	const recognized = setupTeardownFailedInfo(
		carrier({ init, teardown: [init] }),
	).isSome();
	const wrongInit = setupTeardownFailedInfo(
		carrier({ init: "handshake failed", teardown: [] }),
	).isSome();
	const wrongTeardown = setupTeardownFailedInfo(
		carrier({ init, teardown: ["lock"] }),
	).isSome();
	const otherCode = setupTeardownFailedInfo(
		carrier({ init, teardown: [] }, "lifetime/NoDisposeCause"),
	).isSome();
	const notAPanic = setupTeardownFailedInfo(
		issue({ code: CODE, message: "", value: { init, teardown: [] } }),
	).isSome();

	// Then: only the panic with the code and the facts' fields and types passes
	assert(recognized, "a panic with the code and the facts' shape should pass");

	assert(!wrongInit, "an init that is no Panic should not pass");

	assert(!wrongTeardown, "a teardown holding a non-Panic should not pass");

	assert(!otherCode, "another code should not pass");

	assert(!notAPanic, "an issue that is no Panic should not pass");
});

Deno.test("setupTeardownFailedInfo never throws: a hostile cause or facts make it None", () => {
	// Given: a panic whose cause getter throws, and one whose facts are a Proxy that throws on every read
	const throwingCause = new Panic({ message: "", cause: null });
	Object.defineProperty(throwingCause, "cause", {
		get() {
			throw new Error("cause unreadable");
		},
	});
	const hostileFacts = new Proxy(
		{},
		{
			get() {
				throw new Error("facts unreadable");
			},
		},
	);
	const hostile = new Panic({
		message: "",
		cause: issue({
			code: "lifetime/SetupTeardownFailed",
			message: "",
			value: hostileFacts,
		}),
	});

	// When: each is checked
	const fromThrowingCause = setupTeardownFailedInfo(throwingCause).isSome();
	const fromHostileFacts = setupTeardownFailedInfo(hostile).isSome();

	// Then: both are None, and neither read threw
	assert(!fromThrowingCause, "a throwing cause getter should make it None");

	assert(!fromHostileFacts, "facts that throw on a read should make it None");
});

Deno.test("an init panic whose message can't be read still settles a setup teardown Panic", async () => {
	// Given: an init that throws a panic whose message getter throws, and a setup cleanup that fails
	const { panics } = recordingPanics();
	const unreadable = new Panic({ message: "handshake failed", cause: null });
	Object.defineProperty(unreadable, "message", {
		get() {
			throw new Error("message unreadable");
		},
	});
	const flaky = new Resource<undefined, never, Cause>({
		init: (_input, setup) => {
			setup.defer(() => {
				throw new Error("lock already released");
			});
			throw unreadable;
		},
		deinit: () => {},
	});

	// When: it's started
	const result = await flaky.start({ input: undefined, panics }).wait();

	// Then: the payload is the carrier, naming init's panic by its tag alone
	assert(result.isPanicked(), "a panicked init should settle Panicked");
	const failure = result.unwrapPanicked();

	assert(
		setupTeardownFailedInfo(failure).isSome(),
		"the payload should be the carrier",
	);

	assertInstanceOf(failure, Panic, "the carrier should be a Panic");

	assertEquals(
		failure.message,
		"init panicked ([object Error]), and tearing its setup down failed too",
		"the carrier's message should describe init's panic without reading its message",
	);
});

Deno.test("a setup that init adopted elsewhere still ends right after deinit", () => {
	// Given: an init that wrongly gives setup another owner
	/** Why the resource's lifetime ends. */
	const CAUSE = "done";

	const { panics } = recordingPanics();
	const order: string[] = [];
	const elsewhere = new Lifetime<undefined, SetupEnd<Cause>>({
		value: undefined,
		panics,
	});
	const misused = new Resource<undefined, number, Cause>({
		init: (_input, setup) => {
			elsewhere.adopt({ child: setup });
			setup.defer((end) => void order.push(`setup released: ${show(end)}`));
			return 1;
		},
		deinit: () => void order.push("deinit"),
	});

	// When: it's started and ended
	settled(misused.start({ input: undefined, panics }))
		.unwrap()
		.end(CAUSE);

	// Then: setup was released after deinit, synchronously, all the same
	assertEquals(
		order,
		["deinit", `setup released: ended: ${CAUSE}`],
		"setup should be released right after deinit, even with another owner",
	);
});

Deno.test("stacking resources: an inner resource started in init outlives the outer deinit", () => {
	// Given: a repository built on a connection that its init starts and adopts
	/** The database the inner connection opens. */
	const CONNECTION_URL = "db://main";

	/** The table the outer repository prepares. */
	const TABLE = "users";

	const { panics } = recordingPanics();
	const order: string[] = [];
	type ConnectionCause = "closed" | "aborted";
	const connection = new Resource<string, string, ConnectionCause>({
		init: (url) => {
			order.push(`connect ${url}`);
			return url;
		},
		deinit: (url, cause) => void order.push(`disconnect ${url}: ${cause}`),
	});
	const repository = new Resource<string, { readonly table: string }, Cause>({
		init: (table, setup) => {
			const conn = settled(
				connection.start({ input: CONNECTION_URL, panics }),
			).unwrap();
			setup.adopt({
				child: conn,
				fromParent: (end): ConnectionCause => {
					return enumMini.isolate(end, "Ended") ? "closed" : "aborted";
				},
			});
			order.push(`prepare ${table}`);
			return { table };
		},
		deinit: (repo) => void order.push(`flush ${repo.table}`),
	});

	// When: the repository is started, then ended
	const repo = settled(repository.start({ input: TABLE, panics })).unwrap();
	repo.end("done");

	// Then: torn down in reverse: the outer deinit runs while the connection is still open
	assertEquals(
		order,
		[
			`connect ${CONNECTION_URL}`,
			`prepare ${TABLE}`,
			`flush ${TABLE}`,
			`disconnect ${CONNECTION_URL}: closed`,
		],
		"the outer deinit should run before the inner connection closes with its mapped cause",
	);
});

Deno.test("a started lifetime takes the dispose cause given to start", () => {
	// Given: a resource started with a dispose cause
	/** The file the resource opens. */
	const PATH = "a.txt";

	/** The cause `using` ends the file with. */
	const DISPOSE_CAUSE = "done";

	const { panics } = recordingPanics();
	const log: string[] = [];
	const file = new Resource<string, string, Cause>({
		init: (path) => path,
		deinit: (path, cause) => void log.push(`close ${path}: ${cause}`),
	});

	// When: it's used under `using`
	{
		using handle = settled(
			file.start({ input: PATH, panics, disposeCause: DISPOSE_CAUSE }),
		).unwrap();
		handle.with((path) => void log.push(`read ${path}`));
	}

	// Then: deinit got the dispose cause
	assertEquals(
		log,
		[`read ${PATH}`, `close ${PATH}: ${DISPOSE_CAUSE}`],
		"deinit should get the dispose cause given to start",
	);
});

// --- Double faults: the panic hook throws while reporting ---

Deno.test("init's panic is reported once, as its wrapper, even when unwrapped into an outer boundary", async (t) => {
	await t.step("a sync throw", () => {
		// Given: a resource whose init throws, under a recording runtime
		const { panics, reported } = recordingPanics();
		const thrown = new Error("handshake failed");
		const flaky = new Resource<undefined, never, Cause>({
			init: () => {
				throw thrown;
			},
			deinit: () => {},
		});

		// When: it's started, and the Panicked is unwrapped into an outer boundary
		const started = settled(flaky.start({ input: undefined, panics }));
		const outer = settled(panics.catchUnwind(() => started.unwrap()));

		// Then: the hook saw one report, the wrapper, with the original as its cause
		assertEquals(
			reported.length,
			1,
			"the hook should see init's panic once, not again from the outer boundary",
		);
		const [wrapper] = reported;

		assert(wrapper instanceof Panic, "the report should be a Panic");

		assertEquals(
			wrapper.name,
			"Panic (InitFailed)",
			"the report should be init's InitFailed wrapper",
		);

		assertEquals(
			wrapper.cause,
			thrown,
			"the wrapper's cause should be what init threw",
		);

		assert(
			outer.unwrapPanicked() === wrapper,
			"the outer boundary should catch the same wrapper",
		);
	});

	await t.step(
		"an async rejection whose setup teardown fails too",
		async () => {
			// Given: an init that acquires something that fails to release, then rejects
			const { panics, reported } = recordingPanics();
			const flaky = new Resource<undefined, never, Cause>({
				init: (_input, setup) => {
					setup.defer(() => {
						throw new Error("lock already released");
					});
					return Promise.reject(new Error("timed out"));
				},
				deinit: () => {},
			});

			// When: it's started, and the carrier is unwrapped into an outer boundary
			const started = await flaky.start({ input: undefined, panics }).wait();
			const outer = settled(panics.catchUnwind(() => started.unwrap()));

			// Then: the hook saw init's wrapper and the cleanup's panic, never the carrier
			assertEquals(
				reported.length,
				2,
				"the hook should see init's wrapper and the cleanup's panic, once each",
			);

			assert(
				!reported.some((payload) => setupTeardownFailedInfo(payload).isSome()),
				"the hook should never see the carrier",
			);

			assert(
				setupTeardownFailedInfo(outer.unwrapPanicked()).isSome(),
				"the outer boundary should catch the carrier",
			);
		},
	);
});

Deno.test("a double fault in a sync init tears setup down, then start rethrows it", () => {
	// Given: under a throwing hook, an init that acquires something, then throws
	const released: string[] = [];
	const flaky = new Resource<undefined, never, Cause>({
		init: (_input, setup) => {
			setup.defer((cause) => void released.push(show(cause)));
			throw new Error("handshake failed");
		},
		deinit: () => {},
	});

	// When: it's started
	const thrown = assertThrows(() => {
		flaky.start({ input: undefined, panics: brokenPanics() });
	}, "a sync double fault should escape start");

	// Then: setup was released with the hook failure, which start rethrew
	assert(
		hookFailureInfo(thrown).isSome(),
		"start should rethrow the hook failure",
	);

	assertEquals(
		released,
		[
			"init panicked: The panic hook threw Error: reporter offline while reporting Panic (InitFailed): Error: handshake failed.",
		],
		"setup should be released with the hook failure before start rethrows",
	);
});

Deno.test("a double fault in an async init is never thrown: init's panic is the payload", async () => {
	// Given: under a throwing hook, an init that acquires something, then rejects
	const released: string[] = [];
	const timedOut = new Error("timed out");
	const { promise, reject } = watchedRejection(timedOut);
	const flaky = new Resource<undefined, never, Cause>({
		init: (_input, setup) => {
			setup.defer((cause) => void released.push(show(cause)));
			return promise;
		},
		deinit: () => {},
	});

	// When: it's started and init rejects; the escaping double fault is caught
	// here, since in a program nothing holds it and it would crash the process
	const started = flaky.start({ input: undefined, panics: brokenPanics() });
	const escaped = escapedFrom(promise);
	reject();
	const result = await started.wait();

	// Then: Panicked with init's own panic, setup was released, and the PanicHook escaped
	assert(
		result.isPanicked(),
		"an async double fault should still settle Panicked",
	);
	const payload = result.unwrapPanicked();

	assert(payload instanceof Panic, "the payload should be a Panic");

	assertEquals(
		payload.cause,
		timedOut,
		"the payload should be init's own panic, around its rejection",
	);

	assertEquals(released.length, 1, "setup should be released once");

	assert(
		hookFailureInfo(await escaped).isSome(),
		"the hook failure should escape the boundary's callback",
	);
});

Deno.test("start hands out a main Vow of a main Outcome, so it chains", async () => {
	// Given: a resource with a sync init, and one with an async init
	/** The sync init's input, which it holds. */
	const NOW = "a";

	/** The async init's input, which it holds. */
	const LATER = "b";

	const panics = recordingPanics().panics;
	const sync = new Resource<string, string, Cause>({
		init: (input) => input,
		deinit: () => {},
	});
	const later = new Resource<string, string, Cause>({
		init: async (input) => {
			await Promise.resolve();
			return input;
		},
		deinit: () => {},
	});

	// When: each is started
	const now = sync.start({ input: NOW, panics });
	const pending = later.start({ input: LATER, panics });

	// Then: both vows and what they settle with are main values, read with methods
	assertInstanceOf(now, Vow, "a sync start should hand out a main Vow");

	assertInstanceOf(pending, Vow, "an async start should hand out a main Vow");
	const settledNow = now.poll().expectReady("a sync init settles at once");
	const settledLater = await pending.wait();

	assertInstanceOf(
		settledNow,
		Outcome,
		"a sync start should settle a main Outcome",
	);

	assertInstanceOf(
		settledLater,
		Outcome,
		"an async start should settle a main Outcome",
	);

	assertEquals(
		settledNow.unwrap().value().unwrapOr("ended"),
		NOW,
		"the sync lifetime's value should chain as a main Option",
	);

	assertEquals(
		settledLater
			.unwrap()
			.with((value) => value)
			.unwrapOr(""),
		LATER,
		"the async lifetime's with should chain as a main Option",
	);
});
