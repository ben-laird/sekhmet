/**
 * A slice of `scripts/ci/main.ts`'s step graph, expressed as jobs, to show
 * the design can carry the CI runner's semantics (`scripts/ci/src/step.ts`'s
 * `gateStep`): a `success` step with a dependency, a predicate step, a
 * `failure` step, and an `always` step with `continueOnError`. Bodies are
 * stubs that record they ran and fail on demand.
 */

import {
	all,
	always,
	Blocked,
	defineJobs,
	failure,
	type JobRun,
	runJobs,
	Skipped,
	Succeeded,
} from "@sekhmet/job";
import { assert, assertEquals } from "@std/assert";

interface CiMeta {
	/** `isCI || isAI` in `scripts/ci/main.ts` */
	readonly reportsCoverage: boolean;
	/** The stub bodies that should fail */
	readonly failing: ReadonlySet<string>;
	/** Where the stubs record that they ran */
	readonly ran: string[];
}

const { job } = defineJobs((_meta: CiMeta) => ({}));

/** A stub body: records the step, then fails if the metadata says so. */
function stub(name: string): (r: JobRun<CiMeta, unknown>) => void {
	return (r) => {
		r.meta.ran.push(name);
		if (r.meta.failing.has(name)) throw new Error(`${name} failed`);
	};
}

// "Deno Lint": no dependencies.
const lint = job({ name: "Deno Lint", run: stub("Deno Lint") });

// "Deno Test": dependsOn ["Deno Lint"], condition "success" (the default).
const test = job({
	name: "Deno Test",
	plan: (p) => ({ lint: p.needs(lint) }),
	run: stub("Deno Test"),
});

// "Show coverage report": dependsOn ["Deno Test"], condition () => isCI ||
// isAI: the default rule (all the needs succeeded) plus a predicate.
const coverage = job({
	name: "Show coverage report",
	plan: (p) => ({ test: p.needs(test) }),
	runIf: ({ meta, needs }) => {
		return meta.reportsCoverage && all(needs).isSucceeded();
	},
	run: stub("Show coverage report"),
});

// A "failure" step (none in main.ts today): runs only if a dependency is
// unhealthy, else skipped, even after a cancel.
const explainFailure = job({
	name: "Explain failure",
	plan: (p) => ({ test: p.needs(test) }),
	runIf: failure(),
	run: stub("Explain failure"),
});

// "Cleanup coverage data": dependsOn ["Show coverage report"], condition
// "always", continueOnError.
const cleanup = job({
	name: "Cleanup coverage data",
	plan: (p) => ({ coverage: p.needs(coverage) }),
	runIf: always(),
	continueOnError: true,
	run: stub("Cleanup coverage data"),
});

async function ci(meta: Omit<CiMeta, "ran">) {
	const ran: string[] = [];
	const report = (
		await runJobs({
			jobs: { explainFailure, cleanup },
			meta: { ...meta, ran },
		})
	).unwrap();
	return { report, ran };
}

Deno.test("scripts/ci slice: everything passes in CI", async () => {
	// Given: CI mode, nothing failing

	// When: the workflow runs
	const { report, ran } = await ci({
		reportsCoverage: true,
		failing: new Set(),
	});

	// Then: every success step ran, the failure step skipped, cleanup ran last
	assertEquals(
		ran,
		["Deno Lint", "Deno Test", "Show coverage report", "Cleanup coverage data"],
		"every success step and the cleanup should run, in dependency order",
	);

	assertEquals(
		report.outcomes.explainFailure,
		Skipped(),
		"the failure step should be skipped when nothing failed",
	);

	assert(report.passed, "a run with nothing failing should pass");
});

Deno.test("scripts/ci slice: a lint failure blocks downstream", async () => {
	// Given: CI mode, lint failing
	/** The step that fails. */
	const LINT = "Deno Lint";

	// When: the workflow runs
	const { report, ran } = await ci({
		reportsCoverage: true,
		failing: new Set([LINT]),
	});

	// Then: test is blocked by lint; coverage's own condition is false
	assertEquals(
		report.all.get("Deno Test"),
		Blocked([LINT]),
		"test should be blocked by the failed lint",
	);

	assertEquals(
		report.all.get("Show coverage report"),
		Skipped(),
		"coverage should be skipped, since its needs did not all succeed",
	);

	// Then: the failure step and the always step still ran
	assertEquals(
		ran,
		[LINT, "Explain failure", "Cleanup coverage data"],
		"only lint, the failure step and the always step should run",
	);

	assertEquals(
		report.outcomes.explainFailure,
		Succeeded(undefined),
		"the failure step should run and succeed after a failure",
	);

	assertEquals(report.passed, false, "a failed lint should fail the run");
});

Deno.test("scripts/ci slice: local runs skip coverage, cleanup may fail", async () => {
	// Given: a local run (no coverage report) whose cleanup fails
	/** The step that fails. */
	const CLEANUP = "Cleanup coverage data";

	// When: the workflow runs
	const { report, ran } = await ci({
		reportsCoverage: false,
		failing: new Set([CLEANUP]),
	});

	// Then: coverage is skipped by its predicate, and cleanup still ran
	assertEquals(
		report.all.get("Show coverage report"),
		Skipped(),
		"coverage should be skipped by its predicate in a local run",
	);

	assertEquals(
		ran,
		["Deno Lint", "Deno Test", CLEANUP],
		"cleanup should still run after the skipped coverage step",
	);

	// Then: cleanup failed, but continueOnError keeps the run passing
	assert(report.outcomes.cleanup.isFailed(), "the cleanup step should fail");

	assert(
		report.passed,
		"a failure with continueOnError should keep the run passing",
	);
});
