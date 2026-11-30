import { isolate, match, union } from "@sekhmet/enum/core/mini";
import * as result from "@sekhmet/enum/result/mini";
import * as outcome from "@sekhmet/panic/outcome/mini";
import {
	isPending,
	map,
	resolved,
	type Vow,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { AlreadyHandled, Handled, Panicked } from "@/src/attempt/mini/core.ts";
import { or } from "@/src/recovery/mini/combinators.ts";
import { fail, Recovery, succeed } from "@/src/recovery/mini/core.ts";
import { state } from "./accessors.ts";
import { type Issue, issue } from "./core.ts";
import { attempt, handle, recoverWith } from "./handling.ts";

// A config domain.

interface Config {
	readonly port: number;
}
interface Path {
	readonly path: string;
}

/** The config {@linkcode useDefault} repairs every issue with. */
const DEFAULT_CONFIG: Config = { port: 8080 };

/** The error {@linkcode readBackup} always fails with. */
const BACKUP_UNREADABLE = "`app.bak` can't be read.";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<Path, Config> {
	return issue<Path, Config>({
		value: { path },
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: "Create one, or run with the default config.",
	});
}

/** A recovery that always succeeds with {@linkcode DEFAULT_CONFIG}. */
const useDefault: Recovery<Path, Config, never> = new Recovery(() => {
	return resolved(outcome.Ok(DEFAULT_CONFIG));
});

/** A recovery that always fails with {@linkcode BACKUP_UNREADABLE}. */
const readBackup: Recovery<Path, Config, string> = new Recovery(() => {
	return resolved(outcome.Err(BACKUP_UNREADABLE));
});

/** A recovery that settles only when the test resolves it. */
function deferred<E>(): {
	recovery: Recovery<Path, Config, E>;
	settle: (result: outcome.Outcome<Config, E>) => void;
} {
	const { vow, resolve } = vowWithResolver<outcome.Outcome<Config, E>>();
	return { recovery: new Recovery(() => vow), settle: resolve };
}

/** A settled vow's value. */
function settled<T>(vow: Vow<T>): T {
	const current = value(vow);

	assert(isolate(current, "Some"), "the vow should already be settled");
	return union(current);
}

Deno.test("a recovery that succeeds switches the issue in place", () => {
	// Given: an unhandled issue
	const notFoundIssue = notFound("app.json");

	// When: useDefault is attempted
	const ended = settled(attempt(notFoundIssue, useDefault));

	// Then: the attempt handled it, and the same issue now holds the residue
	assert(
		isolate(ended, "Handled"),
		"a succeeding recovery should settle Handled",
	);

	assertEquals(
		union(ended),
		DEFAULT_CONFIG,
		"the attempt should hold the recovery's residue",
	);
	const current = state(notFoundIssue);

	assert(
		isolate(current, "Handled"),
		"the issue itself should have switched to Handled",
	);

	assertStrictEquals(
		union(current),
		DEFAULT_CONFIG,
		"the issue should hold the very residue the recovery gave",
	);
});

Deno.test("a recovery that fails leaves the issue unhandled", () => {
	// Given: an issue and a recovery whose backup read fails
	const notFoundIssue = notFound("app.json");

	// When: it is attempted
	const ended = settled(attempt(notFoundIssue, readBackup));

	// Then: it failed with the error, and the issue still holds its value
	assert(isolate(ended, "Failed"), "a failing recovery should settle Failed");

	assertEquals(
		union(ended),
		BACKUP_UNREADABLE,
		"the attempt should hold the recovery's error",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"a failed recovery should leave the issue unhandled",
	);
});

Deno.test("a handled issue isn't recovered again", () => {
	// Given: an issue already handled by useDefault, and a counting recovery
	const notFoundIssue = notFound("app.json");
	attempt(notFoundIssue, useDefault);
	let runs = 0;
	const other = new Recovery((_: Path) => {
		runs += 1;
		return resolved(outcome.Ok<Config, never>({ port: 1 }));
	});

	// When: a second recovery is attempted
	const ended = settled(attempt(notFoundIssue, other));

	// Then: it didn't run, and the first residue stands
	assertEquals(
		runs,
		0,
		"a recovery should not run on an already handled issue",
	);

	assert(
		isolate(ended, "AlreadyHandled"),
		"attempting a handled issue should settle AlreadyHandled",
	);

	assertEquals(union(ended), DEFAULT_CONFIG, "the first residue should stand");
});

Deno.test("a recovery reads the issue's value", () => {
	// Given: a recovery that derives the residue from the path
	/** The config path the issue holds, which the recovery maps to {@linkcode DEV_PORT}. */
	const PATH = "dev.json";

	/** The port the recovery derives for {@linkcode PATH}. */
	const DEV_PORT = 3000;

	const notFoundIssue = notFound(PATH);
	const byName = new Recovery(({ path }: Path) => {
		return resolved(
			outcome.Ok<Config, never>({ port: path === PATH ? DEV_PORT : 80 }),
		);
	});

	// When: it is attempted
	const ended = settled(attempt(notFoundIssue, byName));

	// Then: the residue came from the value
	assert(
		isolate(ended, "Handled"),
		"the value-reading recovery should settle Handled",
	);

	assertEquals(
		union(ended),
		{ port: DEV_PORT },
		"the residue should be derived from the issue's value",
	);
});

Deno.test("or: a failure moves on to the next recovery", () => {
	// Given: readBackup, which fails, then useDefault
	const notFoundIssue = notFound("app.json");
	const recovery = or(readBackup, useDefault);

	// When: the composed recovery is attempted
	const ended = settled(attempt(notFoundIssue, recovery));

	// Then: useDefault handled it
	assert(
		isolate(ended, "Handled"),
		"or should handle the issue with the next recovery after a failure",
	);

	assertEquals(
		union(ended),
		DEFAULT_CONFIG,
		"the residue should come from the second recovery",
	);
});

Deno.test("or: a success doesn't run the next recovery", () => {
	// Given: useDefault, then a recovery that counts its runs
	const notFoundIssue = notFound("app.json");
	let runs = 0;
	const counting = new Recovery((_: Path) => {
		runs += 1;
		return resolved(outcome.Err<Config, string>("unreachable"));
	});

	// When: the composition is attempted
	const ended = settled(attempt(notFoundIssue, or(useDefault, counting)));

	// Then: the first one handled it, and the second never ran
	assert(
		isolate(ended, "Handled"),
		"or should settle Handled when the first recovery succeeds",
	);

	assertEquals(runs, 0, "or should not run the next recovery after a success");
});

Deno.test("or: when both fail, the last error is the one reported", () => {
	// Given: two recoveries that both fail
	/** The error the second recovery fails with. */
	const CANCELLED = 130;

	const notFoundIssue = notFound("app.json");
	const askUser = new Recovery((_: Path) => {
		return resolved(outcome.Err<Config, number>(CANCELLED));
	});

	// When: they are composed and attempted
	const ended = settled(attempt(notFoundIssue, or(readBackup, askUser)));

	// Then: it failed with the second error, and the issue is still unhandled
	assert(
		isolate(ended, "Failed"),
		"or should settle Failed when both recoveries fail",
	);

	assertEquals(
		union(ended),
		CANCELLED,
		"or should report the last recovery's error",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"the issue should stay unhandled when both fail",
	);
});

Deno.test("an async recovery switches the issue when it settles", async () => {
	// Given: an issue and a recovery waiting on a remote fetch
	/** The config the remote fetch settles with. */
	const REMOTE_CONFIG: Config = { port: 9000 };

	const notFoundIssue = notFound("app.json");
	const remote = deferred<never>();

	// When: it is attempted, then the fetch settles
	const pending = attempt(notFoundIssue, remote.recovery);
	const before = state(notFoundIssue);
	remote.settle(outcome.Ok(REMOTE_CONFIG));

	// Then: the issue stayed unhandled until then, and is handled after
	assert(
		isolate(before, "Unhandled"),
		"the issue should stay unhandled while the recovery runs",
	);
	const ended = await wait(pending);

	assert(
		isolate(ended, "Handled"),
		"the attempt should settle Handled once the fetch succeeds",
	);

	assertEquals(
		union(ended),
		REMOTE_CONFIG,
		"the attempt should hold the fetched config",
	);

	assert(
		isolate(state(notFoundIssue), "Handled"),
		"the issue should be handled once the recovery settles",
	);
});

Deno.test("concurrent attempts: the first to finish handles the issue", async () => {
	// Given: two async recoveries attempted on the same unhandled issue
	/** The config the recovery that finishes first settles with. */
	const FAST_CONFIG: Config = { port: 2 };

	const notFoundIssue = notFound("app.json");
	const slow = deferred<never>();
	const fast = deferred<never>();
	const first = attempt(notFoundIssue, slow.recovery);
	const second = attempt(notFoundIssue, fast.recovery);

	// When: the one started second finishes first
	fast.settle(outcome.Ok(FAST_CONFIG));
	slow.settle(outcome.Ok({ port: 1 }));

	// Then: it handled the issue, and the other reports its residue
	const fastEnded = await wait(second);
	const slowEnded = await wait(first);

	assert(
		isolate(fastEnded, "Handled"),
		"the attempt that finished first should settle Handled",
	);

	assert(
		isolate(slowEnded, "AlreadyHandled"),
		"the attempt that finished later should settle AlreadyHandled",
	);

	assertEquals(
		union(slowEnded),
		FAST_CONFIG,
		"the later attempt should report the winner's residue",
	);
	const current = state(notFoundIssue);

	assert(isolate(current, "Handled"), "the issue should be handled");

	assertEquals(
		union(current),
		FAST_CONFIG,
		"the issue should hold the winner's residue",
	);
});

Deno.test("concurrent attempts: a late failure still reports the handling", async () => {
	// Given: a failing recovery still running when another handles the issue
	const notFoundIssue = notFound("app.json");
	const failing = deferred<string>();
	const pending = attempt(notFoundIssue, failing.recovery);
	attempt(notFoundIssue, useDefault);

	// When: the failing one settles afterwards
	failing.settle(outcome.Err("timed out"));

	// Then: the issue is handled, so it reports AlreadyHandled, not Failed
	const ended = await wait(pending);

	assert(
		isolate(ended, "AlreadyHandled"),
		"a failure after the issue was handled should settle AlreadyHandled",
	);

	assertEquals(
		union(ended),
		DEFAULT_CONFIG,
		"the late attempt should report the residue that handled the issue",
	);
});

Deno.test("concurrent attempts: an early failure reports Failed, and the issue waits for the winner", async () => {
	// Given: a failing and a succeeding recovery, both in flight
	/** The error the failing recovery settles with. */
	const TIMED_OUT = "timed out";

	/** The config the winning recovery settles with. */
	const REMOTE_CONFIG: Config = { port: 9000 };

	const notFoundIssue = notFound("app.json");
	const failing = deferred<string>();
	const winning = deferred<never>();
	const lost = attempt(notFoundIssue, failing.recovery);
	const won = attempt(notFoundIssue, winning.recovery);

	// When: the failing one settles first, then the winner
	failing.settle(outcome.Err(TIMED_OUT));
	const between = state(notFoundIssue);
	const failed = await wait(lost);
	winning.settle(outcome.Ok(REMOTE_CONFIG));

	// Then: the failure is Failed, the issue stayed unhandled until the winner
	// settled, and the winner handled it
	assert(
		isolate(failed, "Failed"),
		"a failure before any handling should settle Failed",
	);

	assertEquals(
		union(failed),
		TIMED_OUT,
		"the failed attempt should hold its error",
	);

	assert(
		isolate(between, "Unhandled"),
		"the issue should stay unhandled between the failure and the win",
	);

	assertEquals(
		await wait(won),
		Handled(REMOTE_CONFIG),
		"the winner should settle Handled with its config",
	);

	assert(
		isolate(state(notFoundIssue), "Handled"),
		"the winner should have handled the issue",
	);
});

Deno.test("or: an async failure moves on to a sync recovery", async () => {
	// Given: an async recovery that will fail, then useDefault
	const notFoundIssue = notFound("app.json");
	const remote = deferred<string>();
	const pending = attempt(notFoundIssue, or(remote.recovery, useDefault));

	assert(
		isPending(pending),
		"the attempt should be pending while the async recovery runs",
	);

	// When: the async one fails
	remote.settle(outcome.Err("offline"));

	// Then: useDefault handled it
	const ended = await wait(pending);

	assert(
		isolate(ended, "Handled"),
		"or should move on to the sync recovery after the async failure",
	);

	assertEquals(
		union(ended),
		DEFAULT_CONFIG,
		"the residue should come from the sync recovery",
	);
});

Deno.test("a cause is just part of the value", () => {
	// Given: a LoadFailed issue whose value carries the NotFound that led to it
	const cause = notFound("app.json");
	const loadFailed = issue<
		{ readonly app: string; readonly cause: Issue<Path, Config> },
		Config
	>({
		value: { app: "api", cause },
		code: "config/LoadFailed",
		message: "Couldn't load the config for `api`.",
	});

	// When: a recovery handles the cause, then hands its residue up
	const viaCause = new Recovery(
		({ cause }: { readonly cause: Issue<Path, Config> }) => {
			return map(attempt(cause, useDefault), (ended) => {
				return match(ended)({
					AlreadyHandled: (config) => outcome.Ok<Config, never>(config),
					Handled: (config) => outcome.Ok<Config, never>(config),
					Failed: (never) => never,
					Panicked: (payload) =>
						outcome.Panicked<Config, never, unknown>(payload),
				});
			});
		},
	);
	const ended = settled(attempt(loadFailed, viaCause));

	// Then: both are handled, with no cause support in Issue itself
	assert(
		isolate(ended, "Handled"),
		"the wrapping issue should be handled through its cause",
	);

	assert(isolate(state(cause), "Handled"), "the cause should be handled too");
});

Deno.test("handle() switches an unhandled issue in place", () => {
	// Given: an unhandled issue
	const notFoundIssue = notFound("app.json");

	// When: it is handled directly
	const ended = handle(notFoundIssue, DEFAULT_CONFIG);

	// Then: it is Handled, and the issue holds the residue
	assertEquals(
		ended,
		Handled(DEFAULT_CONFIG),
		"handle should report Handled with the residue",
	);
	const current = state(notFoundIssue);

	assert(
		isolate(current, "Handled"),
		"handle should switch the issue to Handled",
	);

	assertStrictEquals(
		union(current),
		DEFAULT_CONFIG,
		"the issue should hold the very residue it was handled with",
	);
});

Deno.test("handle() never switches a handled issue back or again", () => {
	// Given: an issue handled once
	const notFoundIssue = notFound("app.json");
	handle(notFoundIssue, DEFAULT_CONFIG);

	// When: it is handled again with another residue
	const ended = handle(notFoundIssue, { port: 1 });

	// Then: the first residue stands
	assertEquals(
		ended,
		AlreadyHandled(DEFAULT_CONFIG),
		"a second handle should report AlreadyHandled with the first residue",
	);

	assertEquals(
		union(state(notFoundIssue)),
		DEFAULT_CONFIG,
		"the issue should keep its first residue",
	);
});

Deno.test("handle() wins over an attempt still running", async () => {
	// Given: an async attempt in flight
	const notFoundIssue = notFound("app.json");
	const remote = deferred<never>();
	const pending = attempt(notFoundIssue, remote.recovery);

	// When: the issue is handled directly, then the recovery succeeds
	handle(notFoundIssue, DEFAULT_CONFIG);
	remote.settle(outcome.Ok({ port: 9000 }));

	// Then: the attempt reports the handling it lost to
	assertEquals(
		await wait(pending),
		AlreadyHandled(DEFAULT_CONFIG),
		"the running attempt should report the handling it lost to",
	);

	assertEquals(
		union(state(notFoundIssue)),
		DEFAULT_CONFIG,
		"the issue should keep the residue handle gave it",
	);
});

Deno.test("recoverWith(): an Ok passes through without running the recovery", () => {
	// Given: an Ok, and a counting recovery
	let runs = 0;
	const counting = new Recovery((_: Path) => {
		runs += 1;
		return resolved(outcome.Ok<Config, never>({ port: 1 }));
	});
	const loaded: result.Result<Config, Issue<Path, Config>> = result.Ok(
		DEFAULT_CONFIG,
	);

	// When: it is recovered
	const recovered = settled(
		recoverWith({ result: loaded, recovery: counting }),
	);

	// Then: it is the same residue, and the recovery never ran
	assertEquals(
		recovered,
		outcome.Ok(DEFAULT_CONFIG),
		"an Ok should pass through as Ok with the same residue",
	);

	assertEquals(runs, 0, "the recovery should not run for an Ok");
});

Deno.test("recoverWith(): an Err becomes Ok once the recovery handles its issue", () => {
	// Given: an Err holding an unhandled issue
	const notFoundIssue = notFound("app.json");
	const loaded: result.Result<Config, Issue<Path, Config>> = result.Err(
		notFoundIssue,
	);

	// When: it is recovered with useDefault
	const recovered = settled(
		recoverWith({ result: loaded, recovery: useDefault }),
	);

	// Then: it is Ok with the residue, and the issue switched in place
	assertEquals(
		recovered,
		outcome.Ok(DEFAULT_CONFIG),
		"a recovered Err should become Ok with the residue",
	);

	assert(
		isolate(state(notFoundIssue), "Handled"),
		"the issue should switch to Handled in place",
	);
});

Deno.test("recoverWith(): an Err whose issue was already handled becomes Ok", () => {
	// Given: an Err holding an issue handled before
	/** The residue the issue was handled with before. */
	const EARLIER: Config = { port: 1 };

	const notFoundIssue = notFound("app.json");
	handle(notFoundIssue, EARLIER);
	const loaded: result.Result<Config, Issue<Path, Config>> = result.Err(
		notFoundIssue,
	);

	// When: it is recovered with a recovery that would fail
	const recovered = settled(
		recoverWith({ result: loaded, recovery: readBackup }),
	);

	// Then: the earlier residue is the Ok
	assertEquals(
		recovered,
		outcome.Ok(EARLIER),
		"an already handled issue should recover as Ok with its earlier residue",
	);
});

Deno.test("recoverWith(): a failed recovery keeps the same, unhandled issue", async () => {
	// Given: an Err, and an async recovery that will fail
	const notFoundIssue = notFound("app.json");
	const loaded: result.Result<Config, Issue<Path, Config>> = result.Err(
		notFoundIssue,
	);
	const remote = deferred<string>();

	// When: it is recovered, and the recovery fails
	const pending = recoverWith({ result: loaded, recovery: remote.recovery });
	remote.settle(outcome.Err("offline"));
	const recovered = await wait(pending);

	// Then: the Err holds the very same issue, still unhandled
	assert(isolate(recovered, "Err"), "a failed recovery should keep the Err");

	assertStrictEquals(
		union(recovered),
		notFoundIssue,
		"the Err should hold the very same issue",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"the issue should stay unhandled",
	);
});

Deno.test("attempt() of a handled issue resolves at once, even with an async recovery", () => {
	// Given: a handled issue and a recovery that never settles
	const notFoundIssue = notFound("app.json");
	handle(notFoundIssue, DEFAULT_CONFIG);
	const never = deferred<never>();

	// When: the recovery is attempted
	const ended = attempt(notFoundIssue, never.recovery);

	// Then: it is already AlreadyHandled
	assertEquals(
		settled(ended),
		AlreadyHandled(DEFAULT_CONFIG),
		"attempting a handled issue should settle AlreadyHandled at once",
	);
});

Deno.test("attempt() accepts fail and succeed recoveries of the issue's types", () => {
	// Given: an issue, and recoveries built from the constructors
	const notFoundIssue = notFound("app.json");

	// When: a failing one, then a succeeding one, is attempted
	const failed = settled(attempt(notFoundIssue, fail<Path, string>("nope")));
	const handled = settled(
		attempt(notFoundIssue, succeed<Path, Config>(DEFAULT_CONFIG)),
	);

	// Then: the first failed and the second handled it
	assert(isolate(failed, "Failed"), "a fail recovery should settle Failed");

	assertEquals(
		handled,
		Handled(DEFAULT_CONFIG),
		"a succeed recovery should settle Handled with its residue",
	);
});

/** A recovery whose outcome is Panicked, as fromPromise's is after a panic. */
function panicking(payload: unknown): Recovery<Path, Config, string> {
	return new Recovery((_: Path) => {
		return resolved(outcome.Panicked<Config, string, unknown>(payload));
	});
}

Deno.test("attempt(): a Panicked outcome settles Panicked and leaves the issue unhandled", () => {
	// Given: an unhandled issue, and a recovery that panics
	const notFoundIssue = notFound("app.json");
	const bug = new Error("bad cache");

	// When: it is attempted
	const ended = settled(attempt(notFoundIssue, panicking(bug)));

	// Then: the attempt is Panicked with the payload, and the issue unhandled
	assertEquals(
		ended,
		Panicked(bug),
		"a panicking recovery should settle Panicked with the payload",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"a panicking recovery should leave the issue unhandled",
	);
});

Deno.test("attempt(): a panic settles Panicked even if another attempt handled the issue first", async () => {
	// Given: an issue, and an async recovery that will panic
	const notFoundIssue = notFound("app.json");
	const { vow, resolve } =
		vowWithResolver<outcome.Outcome<Config, string, unknown>>();
	const slow = new Recovery((_: Path) => vow);
	const bug = new Error("bad cache");

	// When: it is attempted, handled meanwhile, then the recovery panics
	const pending = attempt(notFoundIssue, slow);
	handle(notFoundIssue, { port: 1 });
	resolve(outcome.Panicked(bug));
	const ended = await wait(pending);

	// Then: the attempt is Panicked, not AlreadyHandled
	assertEquals(
		ended,
		Panicked(bug),
		"a panic should settle Panicked even after the issue was handled",
	);
});

Deno.test("recoverWith(): a panicking recovery resurfaces as Panicked", () => {
	// Given: an Err holding an unhandled issue, and a recovery that panics
	const notFoundIssue = notFound("app.json");
	const loaded: result.Result<Config, Issue<Path, Config>> = result.Err(
		notFoundIssue,
	);
	const bug = new Error("bad cache");

	// When: it is recovered
	const recovered = settled(
		recoverWith({ result: loaded, recovery: panicking(bug) }),
	);

	// Then: the outcome is Panicked with the payload, and the issue unhandled
	assertEquals(
		recovered,
		outcome.Panicked(bug),
		"a panicking recovery should resurface as a Panicked outcome",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"a panicking recovery should leave the issue unhandled",
	);
});
