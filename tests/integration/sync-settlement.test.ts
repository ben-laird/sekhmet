/**
 * Sync work stays sync across package boundaries. A config's port is parsed
 * by `@sekhmet/schema`, its failure described as an `@sekhmet/issue` issue
 * and recovered by a repair that an `@sekhmet/breaker` guards, and the app's
 * `@sekhmet/lifetime` ended, all chained on `@sekhmet/vow`. Each scenario
 * makes every stage sync or async, and shows that the chain is pending only
 * from its first async stage, and settles the same way whatever the timing.
 */

import { Breaker, failClosed, type Turnaway } from "@sekhmet/breaker";
import type { GuardError } from "@sekhmet/breaker/guard-error";
import { fromPromise, type Recovery, sync } from "@sekhmet/breaker/recovery";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { issue } from "@sekhmet/issue/issue";
import { Lifetime } from "@sekhmet/lifetime";
import { matrix } from "@sekhmet/matrix";
import type { PanicRuntime } from "@sekhmet/panic";
import { type Outcome, Panicked } from "@sekhmet/panic/outcome";
import { block } from "@sekhmet/primordials/scoping";
import { Schema } from "@sekhmet/schema/core";
import { resolved, type Vow } from "@sekhmet/vow";
import { assert, assertEquals } from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

/** Whether a stage of the chain finishes inside the call, or on a promise. */
type Timing = "sync" | "async";

/** Every timing a stage can have. */
const TIMINGS: Timing[] = ["sync", "async"];

/** What the app's lifetime ends with once the chain has run. */
type AppCause = "shutdown";

/** The error the port schema fails with. */
type PortError = "config/NotAPort";

/** How recovering from the port issue with the guarded repair ends. */
type PortRecovery = Outcome<Result<number, GuardError<unknown, Turnaway>>>;

/** The names of the stages that have run, in the order they ran. */
type StageLog = string[];

/** The port the config names, which is not a number. */
const RAW_PORT = "eighty";

/** Why the port schema rejects the raw port. */
const NOT_A_PORT: PortError = "config/NotAPort";

/** The port the repair falls back to. */
const DEFAULT_PORT = 8080;

/** What the app ends with once the issue is recovered from. */
const SHUTDOWN: AppCause = "shutdown";

/** The order the stages run in, whatever their timing. */
const STAGE_ORDER = [
	"parse",
	"repair",
	"guard",
	"recover",
	`release: ${SHUTDOWN}`,
];

/**
 * Each stage's timing: the port schema's parser, the repair the breaker
 * guards, and the app's cleanup. The guard and the recovery have no timing of
 * their own: they are sync exactly when the stages before them are.
 */
const CASES = matrix({ parse: TIMINGS, repair: TIMINGS, teardown: TIMINGS });

/** Runs `run` now when `timing` is sync, or on a later microtask when async. */
function atTiming<T>({
	timing,
	run,
}: {
	timing: Timing;
	run: () => T;
}): T | Promise<T> {
	return timing === "sync" ? run() : Promise.resolve().then(run);
}

/** A schema that parses an integer port and rejects anything else. */
function portSchema({
	timing,
	log,
}: {
	timing: Timing;
	log: StageLog;
}): Schema<string, number, PortError> {
	return new Schema<string, number, PortError>({
		parse: (input) => {
			return atTiming({
				timing,
				run: (): Result<number, PortError> => {
					log.push("parse");
					const port = Number(input);
					return Number.isInteger(port) ? Ok(port) : Err(NOT_A_PORT);
				},
			});
		},
	});
}

/** A repair that falls back to the default port, sync or on a promise. */
function fallBackToDefaultPort({
	timing,
	log,
	panics,
}: {
	timing: Timing;
	log: StageLog;
	panics: PanicRuntime;
}): Recovery<string, number, unknown> {
	return block((): Recovery<string, number, unknown> => {
		if (timing === "sync") {
			return sync(() => {
				log.push("repair");
				return Ok(DEFAULT_PORT);
			});
		}

		return fromPromise({
			repair: () => {
				return Promise.resolve().then(() => {
					log.push("repair");
					return DEFAULT_PORT;
				});
			},
			panics,
		});
	});
}

/** An app lifetime with one cleanup that logs its release. */
function appWithCleanup({
	timing,
	log,
	panics,
}: {
	timing: Timing;
	log: StageLog;
	panics: PanicRuntime;
}): Lifetime<undefined, AppCause> {
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	app.defer((cause) => {
		return atTiming({
			timing,
			run: (): void => void log.push(`release: ${cause}`),
		});
	});
	return app;
}

for (const { parse, repair, teardown } of CASES) {
	/** The stages that are async; with none, the test never awaits. */
	const asyncStages = [parse, repair, teardown].filter((t) => t === "async");

	Deno.test(`a parse, guarded repair, recovery and teardown settle in order, pending only from the first async stage (parse ${parse}, repair ${repair}, teardown ${teardown})`, async () => {
		// Given: a log each stage writes to when it runs
		const { panics, reported } = recordingPanicRuntime();
		const { clock } = fakeClock();
		const log: StageLog = [];

		// Given: a port schema that rejects a non-numeric port
		const ports = portSchema({ timing: parse, log });

		// Given: a breaker guarding a repair that falls back to the default port
		const breaker = new Breaker({ clock, panics });
		const guarded = breaker
			.guard({
				recovery: fallBackToDefaultPort({ timing: repair, log, panics }),
				whenOpen: failClosed,
			})
			.inspect(() => void log.push("guard"));
		// {}

		// Given: an app lifetime with a cleanup
		const app = appWithCleanup({ timing: teardown, log, panics });

		// When: the raw port is parsed
		const parsed = ports.parse({ input: RAW_PORT, panics });

		// When: its failure is described as an issue, and the guarded repair
		// recovers from it
		const recovered = parsed.andThen((outcome): Vow<PortRecovery> => {
			// A parse that didn't fail settles Panicked, never a throw (#127)
			if (!outcome.isOkAnd((result) => result.isErr())) {
				return resolved(Panicked(outcome));
			}

			const invalid = issue({
				value: outcome.unwrap().unwrapErr(),
				code: NOT_A_PORT,
				message: `The port \`${RAW_PORT}\` is not a number.`,
			});
			return guarded.run(invalid.value());
		});

		// When: the app is ended once the recovery settles
		const ended = recovered.andThen(() => {
			log.push("recover");
			return app.end(SHUTDOWN).toVow();
		});

		// Then: before any await, each stage is pending exactly when it or a
		// stage before it is async
		assertEquals(
			parsed.isPending(),
			parse === "async",
			"the parse should be pending only when its parser is async",
		);

		assertEquals(
			recovered.isPending(),
			parse === "async" || repair === "async",
			"the guarded recovery should be pending only when the parse or the repair is async",
		);

		assertEquals(
			ended.isPending(),
			asyncStages.length > 0,
			"the app's end should be pending only when some stage before it, or its cleanup, is async",
		);

		// When: the chain is awaited, when any of it is async
		if (asyncStages.length > 0) await ended.wait();

		// Then: the parse failed, and the repair recovered with the default port
		assertEquals(
			parsed
				.poll()
				.expectReady("the parse should have settled")
				.unwrap()
				.expectErr("the parse should fail"),
			NOT_A_PORT,
			"the parse should fail the non-numeric port with its error",
		);

		assertEquals(
			recovered
				.poll()
				.expectReady("the recovery should have settled")
				.unwrap()
				.unwrap(),
			DEFAULT_PORT,
			"the guarded repair should recover with the default port",
		);

		// Then: the app tore down cleanly, after every other stage ran in order
		assertEquals(
			ended.poll().expectReady("the app's end should have settled"),
			Ok(SHUTDOWN),
			"the app's teardown should succeed with its cause",
		);

		assertEquals(
			log,
			STAGE_ORDER,
			"the stages should run once each, in order, whatever their timing",
		);

		// Then: the breaker stayed closed, and nothing panicked
		assert(
			breaker.isClosed(),
			"a successful guarded repair should leave the breaker closed",
		);

		assertEquals(reported, [], "nothing should panic on the way");
	});
}
