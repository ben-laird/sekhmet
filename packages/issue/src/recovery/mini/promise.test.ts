import { union } from "@sekhmet/enum/core/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Panic, panic } from "@sekhmet/panic/mini/core";
import { definePanicRuntime } from "@sekhmet/panic/mini/runtime";
import { Ok, unwrapErr, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
import { isPending, map, poll, resolved, wait } from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
} from "@std/assert";
import { isPanicked } from "@/src/attempt/mini/predicates.ts";
import { issue } from "@/src/issue/mini/core.ts";
import { attempt } from "@/src/issue/mini/handling.ts";
import { isUnhandled } from "@/src/issue/mini/predicates.ts";
import { or } from "./combinators.ts";
import { Recovery, run } from "./core.ts";
import { fromPromise } from "./promise.ts";

/** A repair whose promise rejects with a Panic. */
function panicking(_: string): Promise<number> {
	return Promise.resolve().then(() => {
		return panic({ message: "bad cache", cause: null });
	});
}

Deno.test("fromPromise() yields a fulfilled residue as Ok", async () => {
	// Given: a promise-returning repair
	/** The config path the recovery is run on. */
	const PATH = "app.json";

	/** The port the remote fetch yields. */
	const REMOTE_PORT = 9000;

	const panics = definePanicRuntime();
	const fetchRemote = fromPromise({
		repair: (path: string) => Promise.resolve({ path, port: REMOTE_PORT }),
		panics,
	});

	// When: it is run
	const result = run(fetchRemote, PATH);

	// Then: it is pending until the promise settles, then Ok
	assert(
		isPending(result),
		"the run should be pending until the promise settles",
	);

	assertEquals(
		await wait(result),
		Ok({ path: PATH, port: REMOTE_PORT }),
		"a fulfilled promise should settle Ok with its residue",
	);
});

Deno.test("fromPromise() carries a rejection as Err, never unhandled", async () => {
	// Given: an async repair that rejects
	/** The message the repair rejects with. */
	const OFFLINE = "offline";

	const panics = definePanicRuntime();
	const fetchRemote = fromPromise({
		repair: async (_: string): Promise<number> => {
			await Promise.resolve();
			throw new Error(OFFLINE);
		},
		panics,
	});

	// When: it is run and awaited
	const result = await wait(run(fetchRemote, "app.json"));

	// Then: the rejection reason is the Err
	const reason = unwrapErr(result);

	assertInstanceOf(reason, Error, "the Err should be the rejection's Error");

	assertEquals(
		reason.message,
		OFFLINE,
		"the Err should be the very reason the promise rejected with",
	);
});

Deno.test("fromPromise() reports a dependent that throws to the panic hook", async () => {
	// Given: a panic runtime with a recording hook, and a recovery
	/** The message the dependent throws with. */
	const BAD_DEPENDENT = "bad dependent";

	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const fetchRemote = fromPromise({
		repair: (_: string) => Promise.resolve(1),
		panics,
	});

	// When: a dependent of its vow throws when it resolves
	const result = run(fetchRemote, "app.json");
	map(result, () => {
		throw new Error(BAD_DEPENDENT);
	});
	await wait(result);

	// Then: the hook reported the throw itself, once, rather than an
	// unhandled rejection
	assertEquals(reported.length, 1, "the hook should report the throw once");

	assertInstanceOf(
		reported[0],
		Error,
		"the hook should report the thrown Error itself",
	);

	assertEquals(
		reported[0].message,
		BAD_DEPENDENT,
		"the reported Error should be the dependent's throw",
	);
});

Deno.test("fromPromise() settles a Panic rejection as Panicked, reported once", async () => {
	// Given: a panic runtime with a recording hook, and a repair that panics
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const fetchRemote = fromPromise({ repair: panicking, panics });

	// When: it is run and awaited
	const result = await wait(run(fetchRemote, "app.json"));

	// Then: it settled as Panicked with the Panic, which the hook saw once
	const payload = unwrapPanicked(result);

	assertInstanceOf(payload, Panic, "the Panicked payload should be the Panic");

	assertEquals(reported, [payload], "the hook should see the Panic once");
});

Deno.test("fromPromise() keeps a rejection that isn't a Panic as Err", async () => {
	// Given: a recording hook, and a repair rejecting with a plain Error
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const fetchRemote = fromPromise({
		repair: (_: string): Promise<number> => {
			return Promise.reject(new Error("offline"));
		},
		panics,
	});

	// When: it is run and awaited
	const result = await wait(run(fetchRemote, "app.json"));

	// Then: the Error is the Err, and nothing was reported
	assertInstanceOf(
		unwrapErr(result),
		Error,
		"a rejection that isn't a Panic should be the Err",
	);

	assertEquals(reported, [], "the hook should report nothing for an Err");
});

Deno.test("a panic in an async repair stops or, and the attempt settles Panicked", async () => {
	// Given: a panicking recovery with a fallback after it, and an issue
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	let fallbackRuns = 0;
	const fallback = new Recovery((_: string) => {
		fallbackRuns += 1;
		return resolved(Ok<number, never, never>(8080));
	});
	const recovery = or(fromPromise({ repair: panicking, panics }), fallback);
	const notFound = issue<string, number>({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: the issue is attempted and the attempt awaited
	const ended = await wait(attempt(notFound, recovery));

	// Then: it is Panicked with the reported payload, the fallback never ran,
	// and the issue stays unhandled
	assert(isPanicked(ended), "the attempt should settle Panicked");

	assertEquals(
		reported,
		[union(ended)],
		"the hook should have reported the attempt's payload",
	);

	assertEquals(fallbackRuns, 0, "or should not run the fallback after a panic");

	assert(isUnhandled(notFound), "the issue should stay unhandled");
});

Deno.test("fromPromise() doesn't report a panic its runtime already reported", async () => {
	// Given: a repair that catches a panic in a boundary of the same runtime,
	// then resumes it, so the rejection is a Panic already reported
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const fetchRemote = fromPromise({
		repair: async (_: string): Promise<number> => {
			await Promise.resolve();
			const caught = panics.catchUnwind(() => {
				return panic({ message: "bad cache", cause: null });
			});
			return panics.resumeUnwind(
				unwrapPanicked(expectReady(poll(caught), "sync work settles at once")),
			);
		},
		panics,
	});

	// When: it is run and awaited
	const result = await wait(run(fetchRemote, "app.json"));

	// Then: it settled Panicked, and the hook saw it once, from the inner boundary
	assertEquals(
		reported,
		[unwrapPanicked(result)],
		"the hook should see the panic once, from the inner boundary",
	);
});

Deno.test("fromPromise() lets a synchronous throw from repair propagate", () => {
	// Given: a repair that throws before returning a promise
	/** The message the repair throws with. */
	const NOT_A_PATH = "not a path";

	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const broken = fromPromise({
		repair: (_: string): Promise<number> => {
			throw new TypeError(NOT_A_PATH);
		},
		panics,
	});

	// When: it is run

	// Then: the throw reaches the caller, and nothing was reported
	assertThrows(
		() => run(broken, "app.json"),
		TypeError,
		NOT_A_PATH,
		"a sync throw from the repair should reach the caller",
	);

	assertEquals(reported, [], "the hook should report nothing for a sync throw");
});
