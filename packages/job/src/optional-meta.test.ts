/**
 * Optional `meta`: `runJobs` and `planJobs` may omit it whenever every
 * root's metadata type accepts `undefined`, and then every plan, factory
 * and body reads `undefined`. Otherwise it stays required.
 */

import { defineJobs, planJobs, runJobs, Succeeded } from "@sekhmet/job";
import { assertEquals } from "@std/assert";

interface Config {
	readonly target: string;
}

Deno.test("a factory that ignores its parameter needs no meta", async () => {
	// Given: a kit whose factory ignores its parameter, so its metadata is unknown
	/** What the build job returns. */
	const OUT_DIR = "dist";

	/** The build job's name. */
	const BUILD = "build";

	const { job } = defineJobs(() => ({}));
	const build = job({ name: BUILD, run: () => OUT_DIR });

	// When: it runs and plans with meta omitted, and with meta: null as before
	const omitted = (await runJobs({ jobs: { build } })).unwrap();
	const asBefore = (await runJobs({ jobs: { build }, meta: null })).unwrap();
	const planned = planJobs({ jobs: { build } }).unwrap();
	const plannedAsBefore = planJobs({ jobs: { build }, meta: null }).unwrap();

	// Then: both forms compile and run the same graph
	assertEquals(
		omitted.outcomes.build,
		Succeeded(OUT_DIR),
		"a run with meta omitted should run the job",
	);

	assertEquals(
		asBefore.outcomes.build,
		Succeeded(OUT_DIR),
		"a run with meta: null should run the job",
	);

	assertEquals(
		[...planned.jobs.keys()],
		[BUILD],
		"a dry run with meta omitted should plan the job",
	);

	assertEquals(
		[...plannedAsBefore.jobs.keys()],
		[BUILD],
		"a dry run with meta: null should plan the job",
	);
});

Deno.test("an omitted meta reaches plans, the factory and run as undefined", async () => {
	// Given: a kit whose metadata accepts undefined, recording what each part saw
	const seen: { readonly by: string; readonly meta: Config | undefined }[] = [];
	const { job } = defineJobs((meta: Config | undefined) => {
		seen.push({ by: "factory", meta });
		return {};
	});
	const deploy = job({
		name: "deploy",
		plan: (p) => {
			seen.push({ by: "plan", meta: p.meta });
			return {};
		},
		run: (r) => {
			seen.push({ by: "run", meta: r.meta });
		},
	});

	// When: it runs with meta omitted
	(await runJobs({ jobs: { deploy } })).unwrap();

	// Then: each saw undefined
	assertEquals(
		seen,
		[
			{ by: "plan", meta: undefined },
			{ by: "factory", meta: undefined },
			{ by: "run", meta: undefined },
		],
		"the plan, the factory and run should each see an undefined meta",
	);
});

Deno.test("an omitted meta reaches a dry run's plans as undefined", () => {
	// Given: a kit whose metadata accepts undefined, its plan recording p.meta
	const seen: (Config | undefined)[] = [];
	const { job } = defineJobs((_meta: Config | undefined) => ({}));
	const deploy = job({
		name: "deploy",
		plan: (p) => {
			seen.push(p.meta);
			return {};
		},
		run: () => {},
	});

	// When: it plans with meta omitted
	planJobs({ jobs: { deploy } }).unwrap();

	// Then: the plan saw undefined
	assertEquals(
		seen,
		[undefined],
		"a dry run's plan should see an undefined meta",
	);
});

Deno.test("a metadata type that rejects undefined keeps meta required", async () => {
	// Given: a kit whose metadata is a Config, and one whose metadata accepts undefined
	/** The deploy target the given meta names. */
	const TARGET = "prod";

	const { job } = defineJobs((meta: Config) => meta);
	const deploy = job({ name: "deploy", run: (r) => r.ctx.target });
	const optional = defineJobs((_meta: Config | undefined) => ({}));
	const lint = optional.job({ name: "lint", run: () => {} });
	const meta: Config = { target: TARGET };

	// When: meta is omitted for the Config roots, alone or mixed, and then given
	const check = (): void => {
		// @ts-expect-error: meta is required when the metadata rejects undefined
		runJobs({ jobs: { deploy } });
		// @ts-expect-error: a dry run requires it too
		planJobs({ jobs: { deploy } });
		// @ts-expect-error: one root that rejects undefined makes it required
		runJobs({ jobs: { deploy, lint } });
	};
	const report = (await runJobs({ jobs: { deploy, lint }, meta })).unwrap();

	// Then: the omissions don't compile, and mixed roots run given meta
	assertEquals(
		typeof check,
		"function",
		"the type checks should compile as a function that is never called",
	);

	assertEquals(
		report.outcomes.deploy,
		Succeeded(TARGET),
		"mixed roots given meta should run, the Config root reading it",
	);
});

Deno.test("mixed roots whose metadata all accept undefined need no meta", async () => {
	// Given: roots from a kit with unknown metadata and one with Config | undefined
	/** What deploy returns with no target. */
	const NOWHERE = "nowhere";

	/** The deploy target the given meta names. */
	const TARGET = "prod";

	const loose = defineJobs(() => ({}));
	const optional = defineJobs((meta: Config | undefined) => meta);
	const build = loose.job({ name: "build", run: () => "dist" });
	const deploy = optional.job({
		name: "deploy",
		run: (r) => r.ctx?.target ?? NOWHERE,
	});

	// When: they run together with meta omitted, and with a Config
	const omitted = (await runJobs({ jobs: { build, deploy } })).unwrap();
	const given = (
		await runJobs({ jobs: { build, deploy }, meta: { target: TARGET } })
	).unwrap();

	// Then: both compile, and each run sees the meta it was given
	assertEquals(
		omitted.outcomes.deploy,
		Succeeded(NOWHERE),
		"a run with meta omitted should give deploy no target",
	);

	assertEquals(
		given.outcomes.deploy,
		Succeeded(TARGET),
		"a run given a Config should give deploy its target",
	);
});
