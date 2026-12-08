import { Some } from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini";
import * as issues from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini/core";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome/mini";
import {
	isPending,
	resolved,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { firstOf, or, orElse, retry, when } from "./combinators.ts";
import { fail, Recovery, run, succeed, sync } from "./core.ts";

/** A recovery that counts its runs and yields what `results` says next. */
function scripted<R, E>(
	results: readonly Outcome<result.Result<R, E>>[],
): { recovery: Recovery<string, R, E>; runs: () => number } {
	let count = 0;
	const recovery = new Recovery((_: string) => {
		const next = results[Math.min(count, results.length - 1)];
		count += 1;
		if (next === undefined) throw new Error("scripted needs a result");
		return resolved(next);
	});
	return { recovery, runs: () => count };
}

interface Config {
	readonly port: number;
}

Deno.test("or() and firstOf() take the wider residue, with no union", () => {
	// Given: a fail (residue never) and a recovery yielding a Config
	/** The config the default recovery yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	const readBackup = fail<string, string>("no backup");
	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: they are composed in either order, with no annotation
	const backupFirst = or(readBackup, useDefault);
	const defaultFirst = or(useDefault, readBackup);
	const listed = firstOf([readBackup, useDefault]);

	// Then: each is a Config recovery, and runs to the default
	const asConfig: Recovery<string, Config, never> = backupFirst;
	const asConfigToo: Recovery<string, Config, string> = defaultFirst;
	const asConfigListed: Recovery<string, Config, string> = listed;

	assertEquals(
		value(run(asConfig, "app.json")),
		Some(Ok(result.Ok(DEFAULT_CONFIG))),
		"or with the backup first should run to the default",
	);

	assertEquals(
		value(run(asConfigToo, "app.json")),
		Some(Ok(result.Ok(DEFAULT_CONFIG))),
		"or with the default first should yield the default",
	);

	assertEquals(
		value(run(asConfigListed, "app.json")),
		Some(Ok(result.Ok(DEFAULT_CONFIG))),
		"firstOf should run to the default",
	);
});

Deno.test("or() and firstOf() reject unrelated residues", () => {
	// Given: recoveries yielding a number and a Config
	const asNumber = succeed<string, number>(8080);
	const asConfig = succeed<string, Config>({ port: 8080 });

	// When: composing them is written (never run)
	const misuses = (): void => {
		// @ts-expect-error: number and Config have no wider residue but a union
		or(asNumber, asConfig);
		// @ts-expect-error: the same holds across firstOf's list
		firstOf([asNumber, asConfig]);
	};

	// Then: it doesn't type-check
	assert(
		typeof misuses === "function",
		"the misuses should only be written, never run",
	);
});

Deno.test("orElse(): a failure builds the next recovery from its error", () => {
	// Given: a recovery failing with a status, and a builder that reads it
	/** The status the first recovery fails with. */
	const UNAVAILABLE = 503;

	/** The value the recoveries run on; its length plus the status is the residue. */
	const PATH = "app.json";

	const readBackup = fail<string, number>(UNAVAILABLE);
	const seen: number[] = [];
	const next = (status: number): Recovery<string, number, never> => {
		seen.push(status);
		return sync((path: string) => {
			return result.Ok<number, never>(path.length + status);
		});
	};

	// When: the composition is run
	const ran = value(run(orElse(readBackup, next), PATH));

	// Then: the builder got the error, and its recovery ran on the same value
	assertEquals(
		seen,
		[UNAVAILABLE],
		"the builder should get the first recovery's error",
	);

	assertEquals(
		ran,
		Some(Ok(result.Ok(PATH.length + UNAVAILABLE))),
		"the built recovery should run on the same value",
	);
});

Deno.test("orElse(): a success never builds the next recovery", () => {
	// Given: a recovery that succeeds, and a builder that counts its calls
	/** The residue the first recovery succeeds with. */
	const FIRST = 1;

	let built = 0;
	const next = (_: never): Recovery<string, number, never> => {
		built += 1;
		return succeed(2);
	};

	// When: the composition is run
	const ran = value(
		run(orElse(succeed<string, number>(FIRST), next), "app.json"),
	);

	// Then: the first residue is kept, and nothing was built
	assertEquals(
		ran,
		Some(Ok(result.Ok(FIRST))),
		"the first residue should be kept",
	);

	assertEquals(built, 0, "the builder should not run after a success");
});

Deno.test("orElse(): the built recovery's error is the one reported", () => {
	// Given: a failing recovery whose builder returns another failure
	/** The error the first recovery fails with. */
	const NO_BACKUP = "no backup";

	const first = fail<string, string>(NO_BACKUP);

	// When: the composition is run
	const ran = value(
		run(
			orElse(first, (error) => fail(`${error}, no remote`)),
			"app.json",
		),
	);

	// Then: the built recovery's error is reported
	assertEquals(
		ran,
		Some(Ok(result.Err(`${NO_BACKUP}, no remote`))),
		"the built recovery's error should be the one reported",
	);
});

Deno.test("orElse() takes the wider residue in either order, with no union", () => {
	// Given: a fail (residue never) and a recovery yielding a Config
	/** The config the default recovery yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	const readBackup = fail<string, string>("no backup");
	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: they are composed in either order, with no annotation
	const backupFirst = orElse(readBackup, () => useDefault);
	const defaultFirst = orElse(useDefault, () => readBackup);

	// Then: each is a Config recovery
	const asConfig: Recovery<string, Config, never> = backupFirst;
	const asConfigToo: Recovery<string, Config, string> = defaultFirst;

	assertEquals(
		value(run(asConfig, "app.json")),
		Some(Ok(result.Ok(DEFAULT_CONFIG))),
		"orElse with the backup first should run to the default",
	);

	assertEquals(
		value(run(asConfigToo, "app.json")),
		Some(Ok(result.Ok(DEFAULT_CONFIG))),
		"orElse with the default first should yield the default",
	);
});

Deno.test("orElse() rejects an unrelated residue", () => {
	// Given: recoveries yielding a number and a Config
	const asNumber = succeed<string, number>(8080);
	const asConfig = succeed<string, Config>({ port: 8080 });

	// When: composing them is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: number and Config have no wider residue but a union
		orElse(asNumber, () => asConfig);
	};

	// Then: it doesn't type-check
	assert(
		typeof misuse === "function",
		"the misuse should only be written, never run",
	);
});

Deno.test("or(): a failure moves on to the next recovery, on the same value", () => {
	// Given: a failing recovery, then one that reads the value
	/** The value the recoveries run on; its length is the residue. */
	const PATH = "app.json";

	const readBackup: Recovery<string, number, string> = fail("no backup");
	const byLength = sync((path: string) => {
		return result.Ok<number, never>(path.length);
	});

	// When: the composition is run
	const ran = value(run(or(readBackup, byLength), PATH));

	// Then: the second one's residue came from the same value
	assertEquals(
		ran,
		Some(Ok(result.Ok(PATH.length))),
		"the next recovery should run on the same value",
	);
});

Deno.test("or(): a success never runs the next recovery", () => {
	// Given: a recovery that succeeds, then a counting one
	/** The residue the first recovery succeeds with. */
	const FIRST = 1;

	const next = scripted<number, string>([Ok(result.Err("unreachable"))]);

	// When: the composition is run
	const ran = value(run(or(succeed(FIRST), next.recovery), "app.json"));

	// Then: the first residue stands, and the second never ran
	assertEquals(
		ran,
		Some(Ok(result.Ok(FIRST))),
		"the first residue should stand",
	);

	assertEquals(next.runs(), 0, "the next recovery should never run");
});

Deno.test("or(): when both fail, the second error is reported", () => {
	// Given: two failing recoveries with different error types
	/** The error the second recovery fails with. */
	const CANCELLED = 130;

	const first: Recovery<string, number, string> = fail("no backup");
	const second: Recovery<string, number, number> = fail(CANCELLED);

	// When: the composition is run
	const ran = value(run(or(first, second), "app.json"));

	// Then: the first error was dropped
	assertEquals(
		ran,
		Some(Ok(result.Err(CANCELLED))),
		"or should report the second error and drop the first",
	);
});

Deno.test("or(): an async failure moves on once it settles", async () => {
	// Given: an async recovery that will fail, then a sync success
	/** The residue the fallback succeeds with. */
	const FALLBACK = 8080;

	const { vow, resolve } =
		vowWithResolver<Outcome<result.Result<number, string>>>();
	const remote = new Recovery((_: string) => vow);
	const ran = run(or(remote, succeed(FALLBACK)), "app.json");
	const before = isPending(ran);

	// When: the async one fails
	resolve(Ok(result.Err("offline")));

	// Then: it was pending, and the fallback's residue is the result
	assert(before, "the run should be pending while the async recovery runs");

	assertEquals(
		await wait(ran),
		Ok(result.Ok(FALLBACK)),
		"the fallback's residue should be the result",
	);
});

Deno.test("firstOf(): tries each in order and stops at the first success", () => {
	// Given: two failures, a success, and a counting recovery after it
	/** The residue of the first success in the list. */
	const FIRST_SUCCESS = 1;

	const after = scripted<number, string>([Ok(result.Ok(2))]);
	const recovery = firstOf([
		fail<string, string>("no backup"),
		fail<string, string>("no remote"),
		succeed<string, number>(FIRST_SUCCESS),
		after.recovery,
	]);

	// When: it is run
	const ran = value(run(recovery, "app.json"));

	// Then: the first success won, and nothing after it ran
	assertEquals(
		ran,
		Some(Ok(result.Ok(FIRST_SUCCESS))),
		"the first success should win",
	);

	assertEquals(after.runs(), 0, "nothing after the first success should run");
});

Deno.test("firstOf(): when all fail, the last error is reported", () => {
	// Given: recoveries that all fail
	/** The error the last recovery fails with. */
	const LAST = "b";

	const recovery = firstOf([
		fail<string, string>("a"),
		fail<string, string>(LAST),
	]);

	// When: it is run
	const ran = value(run(recovery, "app.json"));

	// Then: the last error is the result
	assertEquals(
		ran,
		Some(Ok(result.Err(LAST))),
		"firstOf should report the last error when all fail",
	);
});

Deno.test("firstOf(): one recovery is that recovery's behavior", () => {
	// Given: a single recovery
	/** The value both runs repair. */
	const PATH = "app.json";

	const only = succeed<string, number>(7);

	// When: firstOf wraps it alone
	const ran = value(run(firstOf([only]), PATH));

	// Then: it behaves the same
	assertEquals(
		ran,
		value(run(only, PATH)),
		"firstOf of one recovery should behave as that recovery",
	);
});

Deno.test("firstOf(): an empty list doesn't type-check", () => {
	// Given: nothing to try

	// When: firstOf([]) is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: firstOf needs at least one recovery
		firstOf([]);
	};

	// Then: it is rejected at compile time
	assert(
		typeof misuse === "function",
		"the misuse should only be written, never run",
	);
});

Deno.test("retry(): runs again after each failure, up to times more", () => {
	// Given: a recovery that fails twice, then succeeds
	/** The residue of the run that succeeds. */
	const SUCCESS = 3;

	const flaky = scripted<number, string>([
		Ok(result.Err("1")),
		Ok(result.Err("2")),
		Ok(result.Ok(SUCCESS)),
	]);

	// When: it is retried up to five more times
	const ran = value(run(retry(flaky.recovery, { times: 5 }), "app.json"));

	// Then: it succeeded on its third run, and stopped there
	assertEquals(
		ran,
		Some(Ok(result.Ok(SUCCESS))),
		"retry should settle with the first success",
	);

	assertEquals(flaky.runs(), 3, "retry should stop at the third run");
});

Deno.test("retry(): keeps the last error once retries run out", () => {
	// Given: a recovery that always fails with its run count
	/** How many more times the recovery is retried. */
	const TIMES = 2;

	let runs = 0;
	const failing = new Recovery((_: string) => {
		runs += 1;
		return resolved(Ok(result.Err<number, number>(runs)));
	});

	// When: it is retried twice more
	const ran = value(run(retry(failing, { times: TIMES }), "app.json"));

	// Then: it ran three times, and the last error is the result
	assertEquals(runs, TIMES + 1, "it should run once, then once per retry");

	assertEquals(
		ran,
		Some(Ok(result.Err(TIMES + 1))),
		"the last run's error should be the result",
	);
});

Deno.test("retry(): times 0 runs the recovery once", () => {
	// Given: a recovery that always fails
	/** The error the recovery always fails with. */
	const NOPE = "nope";

	const failing = scripted<number, string>([Ok(result.Err(NOPE))]);

	// When: it is retried zero more times
	const ran = value(run(retry(failing.recovery, { times: 0 }), "app.json"));

	// Then: it ran once
	assertEquals(
		ran,
		Some(Ok(result.Err(NOPE))),
		"the one run's error should be the result",
	);

	assertEquals(failing.runs(), 1, "times 0 should run the recovery once");
});

Deno.test("retry(): an async recovery runs again once each run settles", async () => {
	// Given: an async recovery that fails once, then succeeds
	/** The residue the second run settles with. */
	const REMOTE_PORT = 9000;

	const pending = [
		vowWithResolver<Outcome<result.Result<number, string>>>(),
		vowWithResolver<Outcome<result.Result<number, string>>>(),
	];
	let runs = 0;
	const remote = new Recovery((_: string) => {
		const next = pending[runs];
		runs += 1;
		if (next === undefined) throw new Error("too many runs");
		return next.vow;
	});
	const ran = run(retry(remote, { times: 3 }), "app.json");

	// When: the first run fails, then the second succeeds
	const runsBefore = runs;
	pending[0]?.resolve(Ok(result.Err("offline")));
	const runsBetween = runs;
	pending[1]?.resolve(Ok(result.Ok(REMOTE_PORT)));

	// Then: each run started only after the last settled
	assertEquals(
		[runsBefore, runsBetween],
		[1, 2],
		"each run should start only after the last one settled",
	);

	assertEquals(
		await wait(ran),
		Ok(result.Ok(REMOTE_PORT)),
		"the second run's success should be the result",
	);
});

Deno.test("retry(): times must be a non-negative integer", () => {
	// Given: a recovery
	const recovery = succeed<string, number>(1);

	// When: retry is given a bad count

	// Then: it panics at once, naming the count, with a breaker/InvalidRetryTimes issue
	for (const times of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
		const thrown = assertThrows(
			() => retry(recovery, { times }),
			Panic,
			`retry's times must be a non-negative integer, got ${times}`,
			`retry should panic at once for times ${times}`,
		);

		assertEquals(
			thrown.name,
			"Panic (breaker/InvalidRetryTimes)",
			"the panic should be named after its issue's code",
		);

		assertInvalidRetryTimes({ thrown, times });
	}
});

Deno.test("retry(): a hostile times from untyped code still panics, described safely", () => {
	// Given: a recovery, and counts whose coercion throws, smuggled past the types
	const recovery = succeed<string, number>(1);
	const throwingToString = {
		toString: (): string => {
			throw new Error("toString should not be called");
		},
	};
	const throwingProxy = new Proxy(
		{},
		{
			get: () => {
				throw new Error("the proxy should not be read");
			},
		},
	);

	const cases = [
		{ hostile: throwingToString, described: "[object Object]" },
		{ hostile: throwingProxy, described: "an unreadable object" },
	];

	for (const { hostile, described } of cases) {
		// Read through `object`, Reflect.get hands back an untyped value, as untyped code would
		const box: object = { hostile };
		const times: number = Reflect.get(box, "hostile");

		// When: retry is given it
		const thrown = assertThrows(
			() => retry(recovery, { times }),
			Panic,
			`retry's times must be a non-negative integer, got ${described}`,
			"retry should panic with a Panic, describing the count without reading it unsafely",
		);

		// Then: the issue holds the count as given
		assertInvalidRetryTimes({ thrown, times });
	}
});

Deno.test("firstOf(): a list with a hole panics with breaker/MissingRecovery when it reaches it", () => {
	// Given: a list whose second slot is a hole, past the types
	/** The error the first recovery fails with, so the list moves on. */
	const NO_BACKUP = "no backup";

	/** The length of the holey list. */
	const COUNT = 2;

	const holey: [
		Recovery<string, number, string>,
		...Recovery<string, number, string>[],
	] = [fail<string, string>(NO_BACKUP)];
	holey.length = COUNT;

	// When: the first fails and firstOf reaches the hole
	const thrown = assertThrows(
		() => run(firstOf(holey), "app.json"),
		Panic,
		`firstOf has no recovery at 1 of ${COUNT}`,
		"firstOf should panic on reaching a hole",
	);

	// Then: the cause is a breaker/MissingRecovery issue holding the index and count
	const cause = issues.readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		[issues.code(cause), issues.message(cause), issues.value(cause)],
		[
			"breaker/MissingRecovery",
			"firstOf has no recovery at an index it tries.",
			{ index: 1, count: COUNT },
		],
		"the issue should hold its code, a neutral message, and the index and count",
	);
});

/** Asserts `thrown`'s cause is the `breaker/InvalidRetryTimes` issue for `times`. */
function assertInvalidRetryTimes({
	thrown,
	times,
}: {
	readonly thrown: Panic<unknown>;
	readonly times: unknown;
}): void {
	const cause = issues.readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		[issues.code(cause), issues.message(cause)],
		[
			"breaker/InvalidRetryTimes",
			"retry's times must be a non-negative integer.",
		],
		"the issue should hold its code and a neutral message",
	);

	const held = issues.value(cause);

	assert(
		typeof held === "object" &&
			held !== null &&
			"times" in held &&
			Object.is(held.times, times),
		"the issue's value should hold the count as given",
	);
}

Deno.test("when(): runs the recovery only for values that pass the test", () => {
	// Given: a guarded, counting recovery
	/** The residue the guarded recovery yields. */
	const DEV_PORT = 3000;

	/** The error a value that fails the test gets. */
	const NOT_DEV = "not a dev config";

	const guarded = scripted<number, string>([Ok(result.Ok(DEV_PORT))]);
	const devDefault = when(guarded.recovery, {
		test: (path) => path.startsWith("dev"),
		otherwise: NOT_DEV,
	});

	// When: it is run on a passing and a failing value
	const dev = value(run(devDefault, "dev.json"));
	const app = value(run(devDefault, "app.json"));

	// Then: the passing one ran it, the other failed at once without running it
	assertEquals(
		dev,
		Some(Ok(result.Ok(DEV_PORT))),
		"a value that passes should run the recovery",
	);

	assertEquals(
		app,
		Some(Ok(result.Err(NOT_DEV))),
		"a value that fails should fail at once with otherwise",
	);

	assertEquals(
		guarded.runs(),
		1,
		"the recovery should run for the passing value only",
	);
});

Deno.test("when(): a failure of the recovery itself passes through", () => {
	// Given: a guarded recovery that fails
	/** The error the guarded recovery fails with. */
	const NOT_FOUND = 404;

	const guarded = when(fail<string, number>(NOT_FOUND), {
		test: () => true,
		otherwise: "skipped",
	});

	// When: it is run on a passing value
	const ran = value(run(guarded, "app.json"));

	// Then: its own error is the result
	assertEquals(
		ran,
		Some(Ok(result.Err(NOT_FOUND))),
		"the recovery's own error should pass through",
	);
});

/** A recovery that fails with its run count, settling on a later microtask. */
function laterFailing(): {
	recovery: Recovery<string, number, number>;
	runs: () => number;
} {
	let count = 0;
	const recovery = new Recovery((_: string) => {
		count += 1;
		const failure = count;
		const { vow, resolve } =
			vowWithResolver<Outcome<result.Result<number, number>>>();
		queueMicrotask(() => resolve(Ok(result.Err(failure))));
		return vow;
	});
	return { recovery, runs: () => count };
}

Deno.test("retry(): many sync retries loop without overflowing the stack", () => {
	// Given: a sync recovery that always fails with its run count
	/** Enough retries to overflow the stack if each nested a call. */
	const TIMES = 10_000;

	let runs = 0;
	const failing = sync((_: string) => {
		runs += 1;
		return result.Err<number, number>(runs);
	});

	// When: it is retried ten thousand more times
	const ran = value(run(retry(failing, { times: TIMES }), "app.json"));

	// Then: it ran every time, settled at once, and kept the last error
	assertEquals(runs, TIMES + 1, "it should run once, then once per retry");

	assertEquals(
		ran,
		Some(Ok(result.Err(TIMES + 1))),
		"it should settle at once with the last run's error",
	);
});

Deno.test("retry(): many async retries settle without nesting the stack", async () => {
	// Given: an async recovery that always fails with its run count
	/** Enough retries to overflow the stack if each nested a call. */
	const TIMES = 10_000;

	const failing = laterFailing();

	// When: it is retried ten thousand more times
	const ran = await wait(
		run(retry(failing.recovery, { times: TIMES }), "app.json"),
	);

	// Then: it ran every time, and kept the last error
	assertEquals(
		failing.runs(),
		TIMES + 1,
		"it should run once, then once per retry",
	);

	assertEquals(
		ran,
		Ok(result.Err(TIMES + 1)),
		"the last run's error should be the result",
	);
});

Deno.test("firstOf(): a long sync list loops without overflowing the stack", () => {
	// Given: twenty thousand and one failing recoveries, then one that succeeds
	/** The residue of the success at the end of the list. */
	const LAST_SUCCESS = -1;

	const failures: Recovery<string, number, number>[] = Array.from(
		{ length: 20_000 },
		(_, index) => fail(index),
	);
	const recovery = firstOf<string, number, number>([
		fail(-2),
		...failures,
		succeed(LAST_SUCCESS),
	]);

	// When: it is run
	const ran = value(run(recovery, "app.json"));

	// Then: it reached the success at the end, at once
	assertEquals(
		ran,
		Some(Ok(result.Ok(LAST_SUCCESS))),
		"firstOf should reach the success at the end, at once",
	);
});

Deno.test("firstOf(): a long async list settles without nesting the stack", async () => {
	// Given: ten thousand async recoveries that all fail
	/** How many recoveries the list holds. */
	const LENGTH = 10_000;

	const failing = laterFailing();
	const recovery = firstOf([
		failing.recovery,
		...Array.from({ length: LENGTH - 1 }, () => failing.recovery),
	]);

	// When: it is run
	const ran = await wait(run(recovery, "app.json"));

	// Then: each ran in turn, and the last error is the result
	assertEquals(failing.runs(), LENGTH, "each recovery should run in turn");

	assertEquals(
		ran,
		Ok(result.Err(LENGTH)),
		"the last recovery's error should be the result",
	);
});

/** A recovery whose outcome is Panicked, as fromPromise's is after a panic. */
function panicked(payload: unknown): Recovery<string, number, string> {
	return new Recovery((_: string) => {
		return resolved(Panicked<result.Result<number, string>>(payload));
	});
}

Deno.test("or(), orElse() and firstOf() stop at a Panicked outcome", () => {
	// Given: a panicking recovery, and a counting fallback
	const bug = new Error("bad cache");
	const fallback = scripted([Ok(result.Ok<number, string>(8080))]);
	let built = 0;

	// When: each tries the fallback after the panicking one
	const results = [
		run(or(panicked(bug), fallback.recovery), "app.json"),
		run(
			orElse(panicked(bug), () => {
				built += 1;
				return fallback.recovery;
			}),
			"app.json",
		),
		run(firstOf([panicked(bug), fallback.recovery]), "app.json"),
	].map(value);

	// Then: each settles with the Panicked outcome, and no fallback ran
	assertEquals(
		results,
		[Some(Panicked(bug)), Some(Panicked(bug)), Some(Panicked(bug))],
		"each composite should settle with the Panicked outcome",
	);

	assertEquals(fallback.runs(), 0, "no fallback should run after a panic");

	assertEquals(built, 0, "orElse should build no fallback after a panic");
});

Deno.test("retry() doesn't retry a Panicked outcome", () => {
	// Given: a recovery that panics on its first run
	const bug = new Error("bad cache");
	let runs = 0;
	const once = new Recovery((_: string) => {
		runs += 1;
		return resolved(Panicked<result.Result<number, string>>(bug));
	});

	// When: it is retried
	const ran = value(run(retry(once, { times: 3 }), "app.json"));

	// Then: it ran once, and settled with the Panicked outcome
	assertEquals(runs, 1, "retry should not run again after a panic");

	assertEquals(
		ran,
		Some(Panicked(bug)),
		"retry should settle with the Panicked outcome",
	);
});

Deno.test("when() passes a Panicked outcome through", () => {
	// Given: a panicking recovery guarded by a test that accepts the value
	const bug = new Error("bad cache");
	const guarded = when(panicked(bug), {
		test: () => true,
		otherwise: "rejected",
	});

	// When: it is run
	const ran = value(run(guarded, "app.json"));

	// Then: the Panicked outcome is the composite's
	assertEquals(
		ran,
		Some(Panicked(bug)),
		"when should pass the Panicked outcome through",
	);
});
