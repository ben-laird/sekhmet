/**
 * Exercises `@sekhmet/issue`: an issue handled in place by a composed
 * recovery, sync and async (through `fromPromise` and a rejection that must
 * stay handled); concurrent attempts, where the first to finish wins;
 * `render` over a wrapped chain; `recoverWith`; and each feature through its
 * main entrypoint, its mini barrel and its single-module paths.
 *
 * @module
 */

import { unionKinds } from "@sekhmet/enum/core/mini";
import { isSome } from "@sekhmet/enum/option/mini";
import { Err, unwrap } from "@sekhmet/enum/result/mini";
import {
	Panicked as AttemptPanicked,
	Failed,
	Handled,
} from "@sekhmet/issue/attempt";
import {
	isPanicked as isAttemptPanicked,
	isResolved,
	map as mapAttempt,
} from "@sekhmet/issue/attempt/mini";
import { toResult as attemptToResult } from "@sekhmet/issue/attempt/mini/accessors";
import { AlreadyHandled } from "@sekhmet/issue/attempt/mini/core";
import { isFailed } from "@sekhmet/issue/attempt/mini/predicates";
import { mapFailed as mapAttemptFailed } from "@sekhmet/issue/attempt/mini/transform";
import { unwrapOr } from "@sekhmet/issue/attempt/mini/unwrap";
import { issue } from "@sekhmet/issue/issue";
import { attempt, handle, issue as miniIssue } from "@sekhmet/issue/issue/mini";
import { code } from "@sekhmet/issue/issue/mini/accessors";
import { Issue } from "@sekhmet/issue/issue/mini/core";
import { recoverWith } from "@sekhmet/issue/issue/mini/handling";
import { isHandled } from "@sekhmet/issue/issue/mini/predicates";
import { render } from "@sekhmet/issue/issue/mini/render";
import { wrap } from "@sekhmet/issue/issue/mini/transform";
import { unwrapHandled } from "@sekhmet/issue/issue/mini/unwrap";
import { fail, succeed } from "@sekhmet/issue/recovery";
import { firstOf, or, orElse } from "@sekhmet/issue/recovery/mini";
import { retry } from "@sekhmet/issue/recovery/mini/combinators";
import {
	Recovery as MiniRecovery,
	run,
} from "@sekhmet/issue/recovery/mini/core";
import { fromPromise } from "@sekhmet/issue/recovery/mini/promise";
import { map as mapRecovery } from "@sekhmet/issue/recovery/mini/transform";
import { Handled as HandledState, IssueState } from "@sekhmet/issue/state";
import { isUnhandledAnd as isStateUnhandledAnd } from "@sekhmet/issue/state/mini";
import { unhandled as stateUnhandled } from "@sekhmet/issue/state/mini/accessors";
import { IssueState as MiniIssueState } from "@sekhmet/issue/state/mini/core";
import { isHandled as isStateHandled } from "@sekhmet/issue/state/mini/predicates";
import { handledOr as stateHandledOr } from "@sekhmet/issue/state/mini/unwrap";
import { definePanicRuntime, panic } from "@sekhmet/panic";
import {
	isPanicked as isOutcomePanicked,
	Ok,
	type Outcome,
	unwrap as unwrapOutcome,
	unwrapErr as unwrapOutcomeErr,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { Panic as PrimordialsPanic } from "@sekhmet/primordials/panic";
import { vowWithResolver, wait } from "@sekhmet/vow/mini";
import { expectEqual } from "../check.ts";

interface Config {
	readonly port: number;
}

function notFound(path: string): Issue<string, Config> {
	return miniIssue<string, Config>({
		value: path,
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: "Create one.",
	});
}

async function exerciseMain(): Promise<void> {
	const subject = issue<string, Config>({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});
	const before = subject.state();
	const ended = await subject
		.attempt(fail("no backup").or(succeed({ port: 8080 })))
		.wait();
	// {}
	expectEqual({
		label: "main Issue attempts a main Recovery, and switches in place",
		actual: [
			ended.isHandled(),
			subject.handled().unwrap(),
			subject.isHandled(),
			Handled(1)
				.map((n) => n + 1)
				.unwrap(),
			Failed("offline")
				.mapFailed((e) => e.length)
				.failed()
				.unwrap(),
		],
		expected: [true, { port: 8080 }, true, 2, 7],
	});
	expectEqual({
		label: "main state() is a main IssueState snapshot, left as it was",
		actual: [
			before instanceof IssueState,
			before instanceof MiniIssueState,
			unionKinds(before),
			unionKinds(subject.state()),
			before.isUnhandled(),
			subject.state().isHandledAnd((c) => c.port === 8080),
			isStateUnhandledAnd(before, (path) => path === "app.json"),
			isStateHandled(subject.state()),
			before.unhandled().unwrap(),
			isSome(stateUnhandled(before)),
			stateHandledOr(before, { port: 1 }),
			HandledState<string, Config>({ port: 2 }).unwrapHandled(),
		],
		expected: [
			true,
			true,
			"Unhandled",
			"Handled",
			true,
			true,
			true,
			true,
			"app.json",
			true,
			{ port: 1 },
			{ port: 2 },
		],
	});
}

async function exerciseMini(): Promise<void> {
	const panics = definePanicRuntime();
	const remote = fromPromise({
		repair: async (path: string): Promise<Config> => {
			await Promise.resolve();
			if (path === "remote.json") return { port: 9000 };
			throw new Error("offline");
		},
		panics,
	});
	const rejected = await wait(run(remote, "app.json"));
	const fetched = await wait(run(remote, "remote.json"));
	const viaRemote = notFound("remote.json");
	const remoteEnded = await wait(
		attempt(
			viaRemote,
			mapRecovery(retry(remote, { times: 1 }), (c) => c),
		),
	);
	expectEqual({
		label: "fromPromise carries fulfilment as Ok and a rejection as Err",
		actual: [
			unwrapOutcome(fetched),
			unwrapOutcomeErr(rejected) instanceof Error,
			isResolved(remoteEnded),
			unwrapHandled(viaRemote),
		],
		expected: [{ port: 9000 }, true, true, { port: 9000 }],
	});

	const reported: unknown[] = [];
	panics.setHook(({ payload }) => reported.push(payload));
	const ofPrimordials = new PrimordialsPanic({ message: "app", cause: null });
	const primordialsBug = await wait(
		run(
			fromPromise({
				repair: (_: string): Promise<Config> => Promise.reject(ofPrimordials),
				panics,
			}),
			"app.json",
		),
	);
	expectEqual({
		label: "fromPromise settles primordials' Panic as Panicked, reported once",
		actual: [
			isOutcomePanicked(primordialsBug) &&
				unwrapPanicked(primordialsBug) === ofPrimordials,
			reported.splice(0).length,
		],
		expected: [true, 1],
	});

	const buggy = fromPromise({
		repair: async (_: string): Promise<Config> => {
			await Promise.resolve();
			return panic({ message: "bad cache", cause: null });
		},
		panics,
	});
	const panicked = notFound("app.json");
	const panickedEnded = await wait(
		attempt(panicked, or(buggy, succeed({ port: 1 }))),
	);
	const bugOutcome = await wait(run(buggy, "app.json"));
	expectEqual({
		label: "a panic settles as Panicked, reported once, and stops or",
		actual: [
			isAttemptPanicked(panickedEnded),
			unionKinds(AttemptPanicked("x")),
			isOutcomePanicked(bugOutcome),
			reported.length,
			isHandled(panicked),
		],
		expected: [true, "Panicked", true, 2, false],
	});

	const raced = notFound("app.json");
	const slow = vowWithResolver<Outcome<Config, string>>();
	const first = attempt(raced, new MiniRecovery((_: string) => slow.vow));
	handle(raced, { port: 1 });
	slow.resolve(Ok({ port: 2 }));
	const lost = await wait(first);
	expectEqual({
		label: "the first to finish handles the issue",
		actual: [
			unionKinds(lost),
			unwrap(attemptToResult(lost)),
			isFailed(mapAttemptFailed(lost, String)),
			unwrapOr(
				mapAttempt(lost, (c) => c.port),
				0,
			),
			unionKinds(AlreadyHandled(1)),
		],
		expected: ["AlreadyHandled", { port: 1 }, false, 1, "AlreadyHandled"],
	});

	const cause = notFound("app.json");
	const top = wrap(cause, { code: "config/LoadFailed", message: "No config." });
	expectEqual({
		label: "render follows a wrapped chain",
		actual: [render(top), code(top), cause instanceof Issue],
		expected: [
			[
				"config/LoadFailed: No config.",
				"caused by config/NotFound: No config file at `app.json`.",
				"  hint: Create one.",
			].join("\n"),
			"config/LoadFailed",
			true,
		],
	});

	const loaded = await wait(
		recoverWith({
			result: Err<Config, Issue<string, Config>>(notFound("app.json")),
			recovery: firstOf([
				fail<string, string>("no"),
				succeed<string, Config>({ port: 3 }),
			]),
		}),
	);
	const recovered = notFound("app.json");
	await wait(attempt(recovered, or(fail("no"), succeed({ port: 4 }))));
	const rebuilt = notFound("app.json");
	await wait(
		attempt(
			rebuilt,
			orElse(fail("no"), (error) => succeed({ port: error.length })),
		),
	);
	expectEqual({
		label: "recoverWith turns a handled Err into Ok; orElse reads the error",
		actual: [
			unwrapOutcome(loaded),
			isHandled(recovered),
			unwrapHandled(rebuilt),
		],
		expected: [{ port: 3 }, true, { port: 2 }],
	});
}

/** Runs the exercise. */
export async function exercise(): Promise<void> {
	await exerciseMain();
	await exerciseMini();
}
