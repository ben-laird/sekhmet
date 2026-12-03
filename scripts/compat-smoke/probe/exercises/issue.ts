/**
 * Exercises `@sekhmet/issue`: an issue built, read and wrapped, `render`
 * over a wrapped chain, and composed recoveries run sync and async (through
 * `fromPromise`, whose rejection must stay an `Err`), each feature through
 * its main entrypoint, its mini barrel and its single-module paths.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue";
import { issue as miniIssue, value } from "@sekhmet/issue/issue/mini";
import { code } from "@sekhmet/issue/issue/mini/accessors";
import { Issue } from "@sekhmet/issue/issue/mini/core";
import { render } from "@sekhmet/issue/issue/mini/render";
import { wrap } from "@sekhmet/issue/issue/mini/transform";
import { fail, succeed } from "@sekhmet/issue/recovery";
import { firstOf, or, orElse } from "@sekhmet/issue/recovery/mini";
import { retry } from "@sekhmet/issue/recovery/mini/combinators";
import { run } from "@sekhmet/issue/recovery/mini/core";
import { fromPromise } from "@sekhmet/issue/recovery/mini/promise";
import { map as mapRecovery } from "@sekhmet/issue/recovery/mini/transform";
import { definePanicRuntime, panic } from "@sekhmet/panic";
import {
	isPanicked as isOutcomePanicked,
	unwrap as unwrapOutcome,
	unwrapErr as unwrapOutcomeErr,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { Panic as PrimordialsPanic } from "@sekhmet/primordials/panic";
import { wait } from "@sekhmet/vow/mini";
import { expectEqual } from "../check.ts";

interface Config {
	readonly port: number;
}

function notFound(path: string): Issue<string> {
	return miniIssue({
		value: path,
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: "Create one.",
	});
}

async function exerciseMain(): Promise<void> {
	const subject = issue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});
	const wrapped = subject.wrap({ code: "config/LoadFailed", message: "No." });
	const ended = await fail("no backup")
		.or(succeed({ port: 8080 }))
		.run(subject.value())
		.wait();
	// {}
	expectEqual({
		label:
			"main Issue reads, wraps and renders; main Recovery runs on its value",
		actual: [
			subject.value(),
			wrapped.value().cause === subject,
			wrapped.render(),
			ended.unwrap(),
		],
		expected: [
			"app.json",
			true,
			"config/LoadFailed: No.\ncaused by config/NotFound: No config file.",
			{ port: 8080 },
		],
	});
}

async function exerciseMini(): Promise<void> {
	const cause = notFound("app.json");
	const top = wrap(cause, { code: "config/LoadFailed", message: "No config." });
	expectEqual({
		label: "render follows a wrapped chain",
		actual: [
			render(top),
			code(top),
			value(top).cause === cause,
			cause instanceof Issue,
		],
		expected: [
			[
				"config/LoadFailed: No config.",
				"caused by config/NotFound: No config file at `app.json`.",
				"  hint: Create one.",
			].join("\n"),
			"config/LoadFailed",
			true,
			true,
		],
	});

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
	const fetched = await wait(
		run(
			mapRecovery(retry(remote, { times: 1 }), (c) => c),
			"remote.json",
		),
	);
	expectEqual({
		label: "fromPromise carries fulfilment as Ok and a rejection as Err",
		actual: [
			unwrapOutcome(fetched),
			unwrapOutcomeErr(rejected) instanceof Error,
		],
		expected: [{ port: 9000 }, true],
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
	const stopped = await wait(run(or(buggy, succeed({ port: 1 })), "app.json"));
	expectEqual({
		label: "a panic settles as Panicked, reported once, and stops or",
		actual: [isOutcomePanicked(stopped), reported.length],
		expected: [true, 1],
	});

	const first = await wait(
		run(
			firstOf([
				fail<string, string>("no"),
				succeed<string, Config>({ port: 3 }),
			]),
			"app.json",
		),
	);
	const rebuilt = await wait(
		run(
			orElse(fail("no"), (error) => succeed({ port: error.length })),
			"app.json",
		),
	);
	expectEqual({
		label: "firstOf takes the first success; orElse reads the error",
		actual: [unwrapOutcome(first), unwrapOutcome(rebuilt)],
		expected: [{ port: 3 }, { port: 2 }],
	});
}

/** Runs the exercise. */
export async function exercise(): Promise<void> {
	await exerciseMain();
	await exerciseMini();
}
