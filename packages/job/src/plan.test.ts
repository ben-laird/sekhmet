import { Result } from "@sekhmet/enum/result";
import {
	always,
	DuplicateName,
	defineJobs,
	planJobs,
	succeeded,
	succeededWith,
	UndeclaredGuardRead,
} from "@sekhmet/job";
import { assertEquals, assertInstanceOf } from "@std/assert";

/** The jobs the context factory was called for. */
const built: string[] = [];

const { job } = defineJobs((_meta: { readonly release: boolean }, { job }) => {
	built.push(job);
	return {};
});

Deno.test("a dry run shows the whole graph, guards and conditions included", () => {
	// Given: a release graph with a guarded need and an always() cleanup
	let ran = false;
	const version = job({
		name: "version",
		run: () => {
			ran = true;
			return "1.2.0";
		},
	});
	const sign = job({ name: "sign", run: () => "sig" });
	const publish = job({
		name: "publish",
		plan: (p) => {
			const v = p.needs(version);
			const stable = succeededWith({
				need: v,
				where: (value) => !value.startsWith("0."),
				describe: "a stable version",
			});
			return {
				version: v,
				signature: p.needsIf({ job: sign, when: stable }),
				dryRun: !p.meta.release,
			};
		},
		run: () => {},
	});
	const cleanup = job({
		name: "cleanup",
		plan: (p) => ({ publish: p.needs(publish) }),
		runIf: always(),
		continueOnError: true,
		run: () => {},
	});

	// When: it is planned, not run
	const graph = planJobs({
		jobs: { cleanup },
		meta: { release: false },
	}).unwrap();

	// Then: every job is there, the guarded one included, and nothing ran
	assertEquals(
		[...graph.jobs.keys()],
		["cleanup", "publish", "version", "sign"],
		"every reachable job should be planned, the guarded one included",
	);

	assertEquals(ran, false, "a dry run should run no job");

	// Then: no context was built: the factory is for jobs that start
	assertEquals(built, [], "a dry run should build no context");

	// Then: each job shows its needs, guards and runIf
	assertEquals(
		graph.jobs.get("publish")?.needs,
		[
			{ job: "version", when: undefined },
			{ job: "sign", when: "version succeeded with a stable version" },
		],
		"a planned job should list its needs, each with its guard's description",
	);

	assertEquals(
		graph.jobs.get("publish")?.plan.dryRun,
		true,
		"a planned job should show its plan's data, read from meta",
	);

	assertEquals(
		graph.jobs.get("cleanup")?.runIf,
		"always()",
		"a planned job should show the runIf it was given",
	);

	assertEquals(
		graph.jobs.get("cleanup")?.continueOnError,
		true,
		"a planned job should show its continueOnError",
	);

	assertEquals(
		graph.jobs.get("publish")?.runIf,
		"success()",
		"a planned job without a runIf should show the success() default",
	);
});

Deno.test("a dry run finds duplicate names, as a run does", () => {
	// Given: two different jobs named "build"
	/** The name both jobs share. */
	const NAME = "build";

	const first = job({ name: NAME, run: () => {} });
	const second = job({ name: NAME, run: () => {} });

	// When: they are planned
	const result = planJobs({
		jobs: { first, second },
		meta: { release: true },
	});

	// Then: DuplicateName
	assertEquals(
		result.unwrapErr(),
		DuplicateName(NAME),
		"two jobs sharing a name should fail the dry run with DuplicateName",
	);
});

Deno.test("a dry run reports a guard reading outside its plan", () => {
	// Given: a guard reading version, which the plan leaves out
	/** The job the guard reads but the plan leaves out. */
	const VERSION = "version";

	/** The job whose plan holds the guard. */
	const PUBLISH = "publish";

	const version = job({ name: VERSION, run: () => "1.2.0" });
	const sign = job({ name: "sign", run: () => "sig" });
	const publish = job({
		name: PUBLISH,
		plan: (p) => {
			const v = p.needs(version);
			return { sign: p.needsIf({ job: sign, when: succeeded(v) }) };
		},
		run: () => {},
	});

	// When: it is planned
	const result = planJobs({ jobs: { publish }, meta: { release: true } });

	// Then: UndeclaredGuardRead, as a run would find
	assertEquals(
		result.unwrapErr(),
		UndeclaredGuardRead({
			job: PUBLISH,
			guard: `${VERSION} succeeded`,
			read: VERSION,
		}),
		"a guard reading a need its plan leaves out should fail the dry run",
	);
});

Deno.test("planJobs hands out a main Result, read with methods", async (t) => {
	await t.step("a valid graph is a main Ok", () => {
		// Given: one job
		/** The planned job's name. */
		const BUILD = "build";

		const build = job({ name: BUILD, run: () => {} });

		// When: it is planned
		const result = planJobs({ jobs: { build }, meta: { release: true } });

		// Then: a main Result, whose methods read the graph
		assertInstanceOf(result, Result, "planJobs should return a main Result");

		assertEquals(
			result.map(({ jobs }) => [...jobs.keys()]).unwrap(),
			[BUILD],
			"the Result's methods should read the planned graph",
		);
	});

	await t.step("an invalid graph is a main Err", () => {
		// Given: two jobs sharing a name
		/** The name both jobs share. */
		const NAME = "build";

		const first = job({ name: NAME, run: () => {} });
		const second = job({ name: NAME, run: () => {} });

		// When: they are planned
		const result = planJobs({
			jobs: { first, second },
			meta: { release: true },
		});

		// Then: a main Result holding the graph error
		assertInstanceOf(
			result,
			Result,
			"planJobs should return a main Result for an invalid graph too",
		);

		assertEquals(
			result.unwrapErr(),
			DuplicateName(NAME),
			"the main Err should hold the graph error",
		);
	});
});
