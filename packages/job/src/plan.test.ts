import { Result } from "@sekhmet/enum/result";
import { unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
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
	const graph = unwrap(
		planJobs({ jobs: { cleanup }, meta: { release: false } }),
	);

	// Then: every job is there, the guarded one included, and nothing ran
	assertEquals(
		[...graph.jobs.keys()],
		["cleanup", "publish", "version", "sign"],
	);

	assertEquals(ran, false);

	// Then: no context was built: the factory is for jobs that start
	assertEquals(built, []);

	// Then: each job shows its needs, guards and runIf
	assertEquals(graph.jobs.get("publish")?.needs, [
		{ job: "version", when: undefined },
		{ job: "sign", when: "version succeeded with a stable version" },
	]);

	assertEquals(graph.jobs.get("publish")?.plan.dryRun, true);

	assertEquals(graph.jobs.get("cleanup")?.runIf, "always()");

	assertEquals(graph.jobs.get("cleanup")?.continueOnError, true);

	assertEquals(graph.jobs.get("publish")?.runIf, "success()");
});

Deno.test("a dry run finds duplicate names, as a run does", () => {
	// Given: two different jobs named "build"
	const first = job({ name: "build", run: () => {} });
	const second = job({ name: "build", run: () => {} });

	// When: they are planned
	const result = planJobs({
		jobs: { first, second },
		meta: { release: true },
	});

	// Then: DuplicateName
	assertEquals(unwrapErr(result), DuplicateName("build"));
});

Deno.test("a dry run reports a guard reading outside its plan", () => {
	// Given: a guard reading version, which the plan leaves out
	const version = job({ name: "version", run: () => "1.2.0" });
	const sign = job({ name: "sign", run: () => "sig" });
	const publish = job({
		name: "publish",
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
		unwrapErr(result),
		UndeclaredGuardRead({
			job: "publish",
			guard: "version succeeded",
			read: "version",
		}),
	);
});

Deno.test("planJobs hands out a main Result, read with methods", async (t) => {
	await t.step("a valid graph is a main Ok", () => {
		// Given: one job
		const build = job({ name: "build", run: () => {} });

		// When: it is planned
		const result = planJobs({ jobs: { build }, meta: { release: true } });

		// Then: a main Result, whose methods read the graph
		assertInstanceOf(result, Result);

		assertEquals(result.map(({ jobs }) => [...jobs.keys()]).unwrap(), [
			"build",
		]);
	});

	await t.step("an invalid graph is a main Err", () => {
		// Given: two jobs sharing a name
		const first = job({ name: "build", run: () => {} });
		const second = job({ name: "build", run: () => {} });

		// When: they are planned
		const result = planJobs({
			jobs: { first, second },
			meta: { release: true },
		});

		// Then: a main Result holding the graph error
		assertInstanceOf(result, Result);

		assertEquals(result.unwrapErr(), DuplicateName("build"));
	});
});
