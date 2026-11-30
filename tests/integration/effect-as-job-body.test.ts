/**
 * An `@sekhmet/effect` effect as an `@sekhmet/job` body. This is an
 * executable spec for the planned `@sekhmet/job/effect` bridge
 * (docs/decisions/job.md, decision 2), through a hand-written adapter: the
 * body forks the effect, the run's signal cancels the fiber, and the fiber's
 * result maps to the job's end.
 *
 * - `Ok(value)` is `Succeeded(value)`.
 * - `Failed(error)` is `Failed(error)`.
 * - `Panicked(payload)` is `Failed(payload)` today, unreported: job has no
 *   `Panicked` end and no panic boundary yet (#189).
 * - `Cancelled` by the run's signal is `Cancelled`.
 *
 * @module
 */

import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import { fork } from "@sekhmet/effect/fiber";
import type { Runtime } from "@sekhmet/effect/runtime";
import { sync } from "@sekhmet/effect/scheduler";
import {
	Cancelled,
	defineJobs,
	Failed,
	type JobEnd,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import { assertEquals } from "@std/assert";
import { effectRuntime, fiberToVow, untilCancelled } from "../support/mod.ts";

/** Why a deploy fails, as a typed error. */
type DeployError = "deploy/RegistryDown";

/** The version a successful deploy ships. */
const VERSION = "1.2.3";

/** The typed error a failing deploy fails with. */
const REGISTRY_DOWN: DeployError = "deploy/RegistryDown";

/** What the run's signal aborts with. */
const SHUTDOWN = "shutdown";

/**
 * Runs `effect` as a job body: forks it on `runtime`, cancels the fiber when
 * `signal` aborts, and settles with the fiber's result the way a job body
 * does. A success resolves; a typed failure or a panic rejects with its
 * error or payload, which job ends `Failed`; a cancel by the signal rejects
 * with the signal's reason, which job ends `Cancelled`.
 *
 * @param options.effect The effect to run
 * @param options.runtime The runtime to fork it on
 * @param options.signal The run's signal, which cancels the fiber
 * @returns A promise of the effect's value, for the job's run to return
 */
async function effectBody<T, E>({
	effect,
	runtime,
	signal,
}: {
	readonly effect: Effect<undefined, T, E>;
	readonly runtime: Runtime<undefined>;
	readonly signal: AbortSignal;
}): Promise<T> {
	const fiber = fork(runtime, effect);
	const cancel = (): void => fiber.cancel();
	signal.addEventListener("abort", cancel, { once: true });
	if (signal.aborted) fiber.cancel();

	const result = await fiberToVow(fiber).wait();
	signal.removeEventListener("abort", cancel);
	if (result.isOk()) return result.unwrap();

	const error = result.unwrapErr();
	if (error.isFailed()) throw error.unwrapFailed();
	if (error.isPanicked()) throw error.unwrapPanicked();
	// Cancelled: the run's abort is what job reads as a cancel
	throw signal.aborted ? signal.reason : new Error("fiber cancelled");
}

/**
 * Runs one job named `deploy` whose body is `effect`, on a sync runtime.
 *
 * @param options.effect The deploy effect
 * @param options.signal The run's signal, if the run can be cancelled
 * @param options.onStart Runs when the job's body starts, before it forks
 * @returns How the deploy job ended
 */
async function deployWith<T, E>({
	effect,
	signal,
	onStart,
}: {
	readonly effect: Effect<undefined, T, E>;
	readonly signal?: AbortSignal;
	readonly onStart?: () => void;
}): Promise<JobEnd<T>> {
	const runtime = effectRuntime(sync());
	const { job } = defineJobs(() => ({}));
	const deploy = job({
		name: "deploy",
		run: (r) => {
			onStart?.();
			return effectBody({ effect, runtime, signal: r.signal });
		},
	});
	const options = signal === undefined ? {} : { signal };
	const report = (await runJobs({ jobs: { deploy }, ...options })).unwrap();
	return report.outcomes.deploy;
}

Deno.test("an effect body that succeeds ends its job Succeeded with the value", async () => {
	// Given: a deploy effect that ships the version
	const effect = Success(VERSION);

	// When: it runs as the deploy job's body
	const end = await deployWith({ effect });

	// Then: the job succeeded with the version
	assertEquals(
		end,
		Succeeded(VERSION),
		"an effect's success should be the job's Succeeded value",
	);
});

Deno.test("an effect body that fails with a typed error ends its job Failed with that error", async () => {
	// Given: a deploy effect that fails because the registry is down
	const effect = Failure<never, DeployError>(REGISTRY_DOWN);

	// When: it runs as the deploy job's body
	const end = await deployWith({ effect });

	// Then: the job failed with the typed error
	assertEquals(
		end,
		Failed(REGISTRY_DOWN),
		"an effect's typed failure should be the job's Failed error",
	);
});

Deno.test("an effect body that panics ends its job Failed with the payload, since job has no Panicked end (pins #189)", async () => {
	// Given: a deploy effect whose mapping throws
	const bug = new Error("manifest missing");
	const effect = Success(VERSION).map((): string => {
		throw bug;
	});

	// When: it runs as the deploy job's body
	const end = await deployWith({ effect });

	// Then: the job failed with the panic's payload, like any expected failure
	assertEquals(
		end,
		Failed(bug),
		"today an effect's panic should end the job Failed with its payload",
	);
});

Deno.test("the run's signal cancels an effect body's fiber, runs its cleanup and ends the job Cancelled", async () => {
	// Given: a run that can be cancelled, and a serving effect that records
	// its cleanup
	const controller = new AbortController();
	const { promise: serving, resolve: started } = Promise.withResolvers<void>();
	const cleanups: string[] = [];
	const effect = untilCancelled<string>({
		onCancel: () => void cleanups.push("stop serving"),
	});

	// When: the job starts serving, then the run is cancelled
	const ending = deployWith({
		effect,
		signal: controller.signal,
		onStart: started,
	});
	await serving;
	controller.abort(SHUTDOWN);
	const end = await ending;

	// Then: the fiber's cleanup ran once, and the job ended Cancelled
	assertEquals(
		cleanups,
		["stop serving"],
		"cancelling the run should cancel the fiber and run its cleanup once",
	);

	assertEquals(
		end,
		Cancelled(),
		"a fiber cancelled by the run's signal should end the job Cancelled",
	);
});
