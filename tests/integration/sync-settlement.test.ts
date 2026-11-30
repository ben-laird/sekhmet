import { Breaker, failClosed, type Turnaway } from "@sekhmet/breaker";
import type { GuardError } from "@sekhmet/breaker/guard-error";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { type Attempt, Handled, Panicked } from "@sekhmet/issue/attempt";
import { issue } from "@sekhmet/issue/issue";
import { fromPromise, type Recovery, sync } from "@sekhmet/issue/recovery";
import { Lifetime } from "@sekhmet/lifetime";
import { matrix } from "@sekhmet/matrix";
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

/** How attempting the port issue with the guarded repair ends. */
type PortAttempt = Attempt<number, GuardError<unknown, Turnaway>>;

/**
 * Each stage's timing: the port schema's parser, the repair the breaker
 * guards, and the app's cleanup. The guard and the attempt have no timing of
 * their own: they are sync exactly when the stages before them are.
 */
const CASES = matrix({ parse: TIMINGS, repair: TIMINGS, teardown: TIMINGS });

for (const { parse, repair, teardown } of CASES) {
	/** The stages that are async; with none, the test never awaits. */
	const asyncStages = [parse, repair, teardown].filter((t) => t === "async");

	Deno.test(`a parse, guarded repair, attempt and teardown settle in order, pending only from the first async stage (parse ${parse}, repair ${repair}, teardown ${teardown})`, async () => {
		// Given: a port schema that fails a non-numeric port, a breaker guarding
		// a repair that falls back to a default port, and an app lifetime with a
		// cleanup, each stage logging when it runs, sync or async as the case says
		/** The port the config names, which is not a number. */
		const RAW_PORT = "eighty";

		/** Why the port schema rejects the raw port. */
		const NOT_A_PORT: PortError = "config/NotAPort";

		/** The port the repair falls back to. */
		const DEFAULT_PORT = 8080;

		/** What the app ends with once the issue is handled. */
		const SHUTDOWN: AppCause = "shutdown";

		/** The order the stages run in, whatever their timing. */
		const STAGE_ORDER = [
			"parse",
			"repair",
			"guard",
			"attempt",
			`release: ${SHUTDOWN}`,
		];

		const { panics, reported } = recordingPanicRuntime();
		const { clock } = fakeClock();
		const log: string[] = [];
		const later = <T>(run: () => T): Promise<T> => {
			return Promise.resolve().then(run);
		};

		const portSchema = new Schema<string, number, PortError>({
			parse: (input) => {
				const parsed = (): Result<number, PortError> => {
					log.push("parse");
					const port = Number(input);
					return Number.isInteger(port) ? Ok(port) : Err(NOT_A_PORT);
				};
				return parse === "sync" ? parsed() : later(parsed);
			},
		});

		const fallBack = block((): Recovery<string, number, unknown> => {
			if (repair === "sync") {
				return sync(() => {
					log.push("repair");
					return Ok(DEFAULT_PORT);
				});
			}

			return fromPromise({
				repair: () => {
					return later(() => {
						log.push("repair");
						return DEFAULT_PORT;
					});
				},
				panics,
			});
		});

		const breaker = new Breaker({ clock, panics });
		const guarded = breaker
			.guard({ recovery: fallBack, whenOpen: failClosed })
			.inspect(() => void log.push("guard"));
		// {}

		const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
		app.defer((cause) => {
			const release = (): void => void log.push(`release: ${cause}`);
			return teardown === "sync" ? release() : later(release);
		});

		// When: the chain is built in one call: parse the raw port, attempt its
		// failure as an issue with the guarded repair, then end the app
		const parsed = portSchema.parse({ input: RAW_PORT, panics });
		const attempted = parsed.andThen((outcome): Vow<PortAttempt> => {
			// A parse that didn't fail settles Panicked, never a throw (#127)
			if (!outcome.isErr()) return resolved(Panicked(outcome));

			const invalid = issue<PortError, number>({
				value: outcome.unwrapErr(),
				code: NOT_A_PORT,
				message: `The port \`${RAW_PORT}\` is not a number.`,
			});
			return invalid.attempt(guarded);
		});
		const ended = attempted.andThen(() => {
			log.push("attempt");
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
			attempted.isPending(),
			parse === "async" || repair === "async",
			"the guarded attempt should be pending only when the parse or the repair is async",
		);

		assertEquals(
			ended.isPending(),
			asyncStages.length > 0,
			"the app's end should be pending only when some stage before it, or its cleanup, is async",
		);

		// When: the chain is awaited, when any of it is async
		if (asyncStages.length > 0) await ended.wait();

		// Then: every stage settled, in order, with the default port handling
		// the issue, a clean teardown, a closed breaker, and nothing reported
		assertEquals(
			parsed
				.poll()
				.expectReady("the parse should have settled")
				.expectErr("the parse should fail"),
			NOT_A_PORT,
			"the parse should fail the non-numeric port with its error",
		);

		assertEquals(
			attempted.poll().expectReady("the attempt should have settled"),
			Handled(DEFAULT_PORT),
			"the guarded repair should handle the issue with the default port",
		);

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

		assert(
			breaker.isClosed(),
			"a successful guarded repair should leave the breaker closed",
		);

		assertEquals(reported, [], "nothing should panic on the way");
	});
}
