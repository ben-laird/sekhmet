/**
 * Following a deploy from async code: a CLI's `deploy --follow` reads the
 * deploy's step stream with `for await`. The deploy runner sends each step
 * as a `Result`, an `Err` when a step fails, so the CLI reads it through
 * `failFast()`, and holds how the deploy ended in the iterator's `ended`.
 *
 * - **Reading in parts:** `values()` makes one iterator, and pulling its
 *   first item by hand before a `for await` over the rest loses nothing.
 * - **Leaving early:** a `break` closes the subscription, so an end that
 *   comes later never settles `ended`. With `preventCancel`, a `break`
 *   pauses the iterator instead: the subscription stays, `ended` settles
 *   when the deploy ends, and the next loop over the same iterator resumes
 *   with the steps that arrived meanwhile (R15).
 * - **Failing loudly:** with `rejectErr`, a failed step rejects the loop
 *   with its error, and `ended` holds it too.
 *
 * Exercises `@sekhmet/nun`'s `values` with `ended`, `preventCancel` and
 * `rejectErr`, and `for await` over a receiver.
 */

import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { type Channel, channel, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals, assertRejects } from "@std/assert";

/** One step of a deploy. */
interface Step {
	readonly name: string;
	readonly warning?: string;
}

/** Why a step failed. */
interface StepFailure {
	readonly step: string;
	readonly exitCode: number;
}

/** The first step. */
const STEP_BUILD: Step = { name: "build" };

/** The second step, which passes with a warning. */
const STEP_MIGRATE: Step = { name: "migrate", warning: "slow migration" };

/** The last step. */
const STEP_RELEASE: Step = { name: "release" };

/** The steps of a deploy that goes well. */
const STEPS: readonly Step[] = [STEP_BUILD, STEP_MIGRATE, STEP_RELEASE];

/** The exit code of a failing step. */
const EXIT_CODE = 2;

/** A deploy's step stream: each step a Result, so a step can fail. */
function openDeploy(): Channel<Result<Step, StepFailure>> {
	return channel<Result<Step, StepFailure>>({ panics: definePanicRuntime() });
}

/** Runs the steps, each on its own microtask, then finishes the deploy. */
async function runSteps({
	deploy,
	steps,
}: {
	readonly deploy: Sender<Result<Step, StepFailure>>;
	readonly steps: readonly Step[];
}): Promise<void> {
	for (const step of steps) {
		await Promise.resolve();
		deploy.send(Ok(step));
	}
	deploy.done();
}

/** Loops over the steps until the first warning, then breaks. */
async function readUntilWarning(
	steps: AsyncIterable<Step, undefined>,
): Promise<string[]> {
	const read: string[] = [];
	for await (const step of steps) {
		read.push(step.name);
		if (step.warning !== undefined) break;
	}
	return read;
}

Deno.test("the CLI reads the first step by hand, then loops over the rest", async () => {
	// Given: a deploy, and the CLI's iterator over its fail-fast steps
	const deploy = openDeploy();
	const steps = deploy.receiver.failFast().values();

	// When: the runner runs every step; the CLI pulls the first as the
	// header, then loops
	const running = runSteps({ deploy: deploy.sender, steps: STEPS });
	const header = await steps.next();
	const rest: string[] = [];
	for await (const step of steps) {
		rest.push(step.name);
	}
	await running;

	// Then: the header and the loop between them read every step, and ended
	// holds the deploy's Done, under Ok(Ok)
	assertEquals(
		header,
		{ done: false, value: STEP_BUILD },
		"the first pull should read the first step",
	);

	assertEquals(rest, ["migrate", "release"], "the loop should read the rest");

	assert(
		(await steps.ended.wait()).isOkAnd((end) => end.isOkAnd((e) => e.isDone())),
		"ended should hold Ok(Ok(Done))",
	);
});

Deno.test("breaking at the first warning leaves ended pending, even once the deploy ends", async () => {
	// Given: the CLI's iterator, with the default options
	const deploy = openDeploy();
	const steps = deploy.receiver.failFast().values();

	// When: the CLI stops at the first warning, then the deploy finishes
	deploy.sender.send(Ok(STEP_BUILD));
	deploy.sender.send(Ok(STEP_MIGRATE));
	await readUntilWarning(steps);
	await runSteps({ deploy: deploy.sender, steps: [STEP_RELEASE] });

	// Then: the break closed the subscription, so ended never heard the end
	assert(
		steps.ended.isPending(),
		"ended should stay pending after a break without preventCancel",
	);
});

Deno.test("with preventCancel, a break pauses: ended settles, and the next loop reads the rest", async () => {
	// Given: the CLI's iterator, keeping its subscription past a break
	const deploy = openDeploy();
	const steps = deploy.receiver.failFast().values({ preventCancel: true });

	// When: the CLI stops at the first warning, the deploy finishes, and the
	// CLI loops over the same iterator again
	deploy.sender.send(Ok(STEP_BUILD));
	deploy.sender.send(Ok(STEP_MIGRATE));
	const read = await readUntilWarning(steps);
	await runSteps({ deploy: deploy.sender, steps: [STEP_RELEASE] });
	const end = await steps.ended.wait();
	const after: string[] = [];
	for await (const step of steps) {
		after.push(step.name);
	}

	// Then: ended settled with the deploy's Done while the iterator was
	// paused, and the loop after the break resumed with the step sent meanwhile
	assertEquals(
		read,
		["build", "migrate"],
		"the loop should stop at the warning",
	);

	assert(
		end.isOkAnd((result) => result.isOkAnd((ending) => ending.isDone())),
		"ended should settle with Done despite the break",
	);

	assertEquals(
		after,
		["release"],
		"a loop after the break should resume with the step sent while paused",
	);
});

Deno.test("with rejectErr, a failed step rejects the loop, and ended holds it too", async () => {
	// Given: the CLI's iterator, failing loudly
	const deploy = openDeploy();
	const steps = deploy.receiver.failFast().values({ rejectErr: true });

	// When: the build passes and the migration fails
	deploy.sender.send(Ok({ name: "build" }));
	deploy.sender.send(Err({ step: "migrate", exitCode: EXIT_CODE }));
	const read: string[] = [];
	const rejection = await assertRejects(async () => {
		for await (const step of steps) {
			read.push(step.name);
		}
	}, "the loop should reject at the failed step");

	// Then: the loop read the build, then rejected with the failure itself,
	// and ended holds the same failure, under Ok(Err)
	assertEquals(read, ["build"], "the step before the failure should be read");

	assertEquals(
		rejection,
		{ step: "migrate", exitCode: EXIT_CODE },
		"the loop should reject with the failure itself",
	);

	assertEquals(
		(await steps.ended.wait()).unwrap().unwrapErr().exitCode,
		EXIT_CODE,
		"ended should hold the failure too",
	);
});

Deno.test("a plain for await over the receiver reads values; the end needs values()", async () => {
	// Given: a deploy whose steps the CLI reads with for await, straight off
	// the fail-fast receiver
	const deploy = openDeploy();
	const steps = deploy.receiver.failFast();
	const read: string[] = [];
	const reading = (async () => {
		for await (const step of steps) {
			read.push(step.name);
		}
	})();

	// When: the migration fails
	deploy.sender.send(Ok({ name: "build" }));
	deploy.sender.send(Err({ step: "migrate", exitCode: EXIT_CODE }));
	await reading;

	// Then: the loop read the build and finished quietly: an Err doesn't
	// reject without rejectErr, and this loop's iterator, with the end in
	// it, was never in hand
	assertEquals(read, ["build"], "the loop should finish quietly at the Err");
});
