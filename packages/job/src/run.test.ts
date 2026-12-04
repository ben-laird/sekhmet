import * as miniEnum from "@sekhmet/enum/core/mini";
import { Result } from "@sekhmet/enum/result";
import { readIssue } from "@sekhmet/issue/issue";
import {
	always,
	Blocked,
	Cancelled,
	Cycle,
	cancelled,
	DuplicateName,
	defineJobs,
	type EndView,
	failed,
	failure,
	type GraphError,
	type Job,
	type JobEnd,
	type JobEvent,
	type PlanRecord,
	planJobs,
	type Roots,
	type RunReport,
	runJobs,
	Skipped,
	Succeeded,
	succeeded,
	succeededWith,
	UndeclaredGuardRead,
} from "@sekhmet/job";
import { Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";

const { job } = defineJobs((_meta: null) => ({}));

/** Runs `jobs` with null metadata, failing the test if it takes over 2s. */
async function run<J extends Roots<null>>({
	jobs,
	events,
	signal,
	failFast,
}: {
	readonly jobs: J;
	readonly events?: string[];
	readonly signal?: AbortSignal;
	readonly failFast?: boolean;
}): Promise<Result<RunReport<J>, GraphError>> {
	/** How long a run may take before the test fails, in milliseconds. */
	const RUN_TIMEOUT_MS = 2000;

	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error("run did not settle")),
			RUN_TIMEOUT_MS,
		);
	});
	try {
		return await Promise.race([
			runJobs({
				jobs,
				meta: null,
				signal,
				failFast,
				onEvent: (event) => events?.push(describe(event)),
			}),
			timeout,
		]);
	} finally {
		clearTimeout(timer);
	}
}

/** One line per event, so a test can compare the whole sequence. */
function describe(event: JobEvent): string {
	return miniEnum.match(event)({
		Started: ({ job }) => `Started ${job}`,
		StepStarted: ({ job, step }) => `StepStarted ${job}/${step}`,
		StepSucceeded: ({ job, step }) => `StepSucceeded ${job}/${step}`,
		StepFailed: ({ job, step }) => `StepFailed ${job}/${step}`,
		Finished: ({ job, outcome }) => `Finished ${job} ${kind(outcome)}`,
		Skipped: ({ job }) => `Skipped ${job}`,
		Blocked: ({ job, blockedBy }) => `Blocked ${job} by ${blockedBy.join(",")}`,
		Cancelled: ({ job }) => `Cancelled ${job}`,
	});
}

function kind(outcome: JobEnd<unknown>): string {
	return miniEnum.match(outcome)({
		Succeeded: () => "Succeeded",
		Failed: () => "Failed",
		Skipped: () => "Skipped",
		Blocked: () => "Blocked",
		Cancelled: () => "Cancelled",
	});
}

/** A job reached by the run, by name, failing if it wasn't reached. */
function reached({
	report,
	name,
}: {
	readonly report: RunReport<unknown>;
	readonly name: string;
}): JobEnd<unknown> {
	const outcome = report.all.get(name);

	assert(outcome !== undefined, `${name} should have been reached`);
	return outcome;
}

/** Rejects when `signal` aborts; a body that honours cancellation. */
function untilAborted(signal: AbortSignal): Promise<never> {
	return new Promise((_, reject) => {
		if (signal.aborted) reject(signal.reason);
		signal.addEventListener("abort", () => reject(signal.reason), {
			once: true,
		});
	});
}

/** A job whose body throws `message`. */
function failing(name: string): Job<string, null> {
	return job({
		name,
		run: (): string => {
			throw new Error(`${name} broke`);
		},
	});
}

Deno.test("the report mirrors the roots, typed per key", async () => {
	// Given: two roots returning different types
	/** The string root's value. */
	const VERSION = "1.2.0";

	/** The number root's value. */
	const COUNT = 3;

	const version = job({ name: "version", run: () => VERSION });
	const count = job({ name: "count", run: () => COUNT });

	// When: they run as a record
	const report = (await run({ jobs: { version, count } })).unwrap();

	// Then: each root's outcome sits under its key, with its own type
	const text: JobEnd<string> = report.outcomes.version;
	const number: JobEnd<number> = report.outcomes.count;

	assertEquals(
		text,
		Succeeded(VERSION),
		"the string root should report its value under its own key",
	);

	assertEquals(
		number,
		Succeeded(COUNT),
		"the number root should report its value under its own key",
	);

	assertEquals(
		[...report.all.keys()].sort(),
		["count", "version"],
		"all should hold every job the run reached",
	);

	assert(report.passed, "a run of succeeding jobs should pass");
});

Deno.test("runJobs hands out a main Result, read with methods", async (t) => {
	await t.step("a graph that runs is a main Ok", async () => {
		// Given: one job
		const build = job({ name: "build", run: () => "dist" });

		// When: it runs
		const result = await runJobs({ jobs: { build }, meta: null });

		// Then: a main Result, whose methods read the report
		assertInstanceOf(result, Result, "runJobs should return a main Result");

		assertEquals(
			result.map((report) => report.passed).unwrap(),
			true,
			"the Result's methods should read the report",
		);
	});

	await t.step("an invalid graph is a main Err", async () => {
		// Given: two jobs sharing a name
		/** The name both jobs share. */
		const NAME = "build";

		const first = job({ name: NAME, run: () => {} });
		const second = job({ name: NAME, run: () => {} });

		// When: both run
		const result = await runJobs({ jobs: { first, second }, meta: null });

		// Then: a main Result holding the graph error
		assertInstanceOf(
			result,
			Result,
			"runJobs should return a main Result for an invalid graph too",
		);

		assertEquals(
			result.unwrapErr(),
			DuplicateName(NAME),
			"the main Err should hold the graph error",
		);
	});
});

Deno.test("each job runs once per run, and dependents share its result", async () => {
	// Given: a diamond: two jobs need build, and the root needs both
	let builds = 0;
	const build = job({
		name: "build",
		run: () => {
			builds += 1;
			return { outDir: "dist" };
		},
	});
	const test = job({
		name: "test",
		plan: (p) => ({ build: p.needs(build) }),
		run: (_r, { build }) => build,
	});
	const lint = job({
		name: "lint",
		plan: (p) => ({ build: p.needs(build) }),
		run: (_r, { build }) => build,
	});
	const gate = job({
		name: "gate",
		plan: (p) => ({ test: p.needs(test), lint: p.needs(lint) }),
		run: (_r, { test, lint }) => test === lint,
	});

	// When: the root and build itself run
	const report = (await run({ jobs: { gate, build } })).unwrap();

	// Then: build ran once, and both dependents got the same object
	assertEquals(builds, 1, "a job two dependents need should run once");

	assertEquals(
		report.outcomes.gate,
		Succeeded(true),
		"both dependents should get the very same value",
	);
});

Deno.test("a failed need blocks its dependents, transitively", async () => {
	// Given: lint fails; test needs lint and build; gate needs test
	/** The failing job's name. */
	const LINT = "lint";

	/** The name of the job that needs lint and build. */
	const TEST = "test";

	/** The healthy need's name. */
	const BUILD = "build";

	/** What build returns. */
	const OUT_DIR = "dist";

	const lint = failing(LINT);
	const build = job({ name: BUILD, run: () => OUT_DIR });
	const test = job({
		name: TEST,
		plan: (p) => ({ lint: p.needs(lint), build: p.needs(build) }),
		run: () => {},
	});
	const gate = job({
		name: "gate",
		plan: (p) => ({ test: p.needs(test), lint: p.needs(lint) }),
		run: () => {},
	});

	// When: gate runs
	const report = (await run({ jobs: { gate } })).unwrap();

	// Then: Blocked names every unhealthy need, in declaration order
	assertEquals(
		reached({ report, name: TEST }),
		Blocked([LINT]),
		"a job needing a failed job should be blocked by it",
	);

	assertEquals(
		report.outcomes.gate,
		Blocked([TEST, LINT]),
		"Blocked should name every unhealthy need, in declaration order",
	);

	assertEquals(
		reached({ report, name: BUILD }),
		Succeeded(OUT_DIR),
		"a need unrelated to the failure should still succeed",
	);

	assertEquals(report.passed, false, "a failure should fail the run");
});

Deno.test("Blocked keeps plan order for integer-like job names", async () => {
	// Given: three failing needs named z, 2 and 1, declared in that order
	/** A name a record would keep in insertion order. */
	const Z = "z";

	/** An integer-like name, which a record would move to the front. */
	const TWO = "2";

	/** An integer-like name, which a record would sort first. */
	const ONE = "1";

	const gate = job({
		name: "gate",
		plan: (p) => {
			return {
				needs: [
					p.needs(failing(Z)),
					p.needs(failing(TWO)),
					p.needs(failing(ONE)),
				],
			};
		},
		run: () => {},
	});

	// When: it runs
	const report = (await run({ jobs: { gate } })).unwrap();

	// Then: Blocked names them as declared, not in a record's key order
	assertEquals(
		report.outcomes.gate,
		Blocked([Z, TWO, ONE]),
		"Blocked should name the needs as declared, not in a record's key order",
	);
});

Deno.test("needs nested in arrays and records resolve in place", async () => {
	// Given: needs inside arrays of records, beside data and a Map
	/** The first need's label. */
	const A = "a";

	/** The second need's label. */
	const B = "b";

	/** The sum of the two needs' values, 1 and 2. */
	const TOTAL = 3;

	const a = job({ name: "a", run: () => 1 });
	const b = job({ name: "b", run: () => 2 });
	const lookup = new Map([["k", "v"]]);
	const sum = job({
		name: "sum",
		plan: (p) => {
			return {
				items: [
					{ label: A, value: p.needs(a) },
					{ label: B, value: p.needs(b) },
				],
				lookup,
			};
		},
		run: (_r, { items, lookup: found }) => {
			const total: number = items.reduce((n, { value }) => n + value, 0);
			return { total, labels: items.map(({ label }) => label), found };
		},
	});

	// When: it runs
	const report = (await run({ jobs: { sum } })).unwrap();

	// Then: each need became its value; the Map passed through untouched
	const value = report.outcomes.sum.succeeded().unwrap();

	assertEquals(
		value.total,
		TOTAL,
		"each nested need should resolve to its value in place",
	);

	assertEquals(
		value.labels,
		[A, B],
		"the plain data beside the needs should be kept",
	);

	assert(
		value.found === lookup,
		"a Map in the plan should be passed through untouched",
	);
});

Deno.test("needsIf pulls a job in only when its guard holds", async (t) => {
	const version = job({ name: "version", run: () => "1.4.0" });
	let signed = 0;
	const sign = job({
		name: "sign",
		run: () => {
			signed += 1;
			return "sig";
		},
	});
	const publish = job({
		name: "publish",
		plan: (p) => {
			const v = p.needs(version);
			const stable = succeededWith({
				need: v,
				where: (value) => !value.startsWith("0."),
				describe: "a stable version",
			});
			return { version: v, signature: p.needsIf({ job: sign, when: stable }) };
		},
		run: (_r, { version, signature }) => `${version} ${signature ?? "none"}`,
	});

	await t.step("a true guard pulls the job in", async () => {
		// Given: a stable version
		signed = 0;

		// When: publish runs
		const report = (await run({ jobs: { publish } })).unwrap();

		// Then: sign ran, and publish got its value
		assertEquals(
			report.outcomes.publish,
			Succeeded("1.4.0 sig"),
			"a true guard should pull the job in and hand its value to the dependent",
		);

		assertEquals(signed, 1, "the pulled-in job should run once");
	});

	await t.step(
		"a false guard leaves the need undefined, and never runs it",
		async () => {
			// Given: a 0.x version
			/** What draft returns when it has no signature. */
			const NONE = "none";

			signed = 0;
			const early = job({ name: "version", run: () => "0.3.0" });
			const draft = job({
				name: "draft",
				plan: (p) => {
					const v = p.needs(early);
					const stable = succeededWith({
						need: v,
						where: (value) => !value.startsWith("0."),
						describe: "a stable version",
					});
					return {
						version: v,
						signature: p.needsIf({ job: sign, when: stable }),
					};
				},
				run: (_r, { signature }) => signature ?? NONE,
			});

			// When: it runs
			const report = (await run({ jobs: { draft } })).unwrap();

			// Then: sign was never reached
			assertEquals(
				report.outcomes.draft,
				Succeeded(NONE),
				"a false guard should leave the need undefined",
			);

			assertEquals(signed, 0, "a false guard should never run its job");

			assertEquals(
				report.all.has("sign"),
				false,
				"a false guard's job should not be reached at all",
			);
		},
	);
});

Deno.test("a pulled-in need that fails blocks its dependent", async () => {
	// Given: a guard that holds, pulling in a job that fails
	/** The pulled-in job, which fails. */
	const DEPLOY = "deploy";

	const build = job({ name: "build", run: () => "dist" });
	const deploy = failing(DEPLOY);
	const release = job({
		name: "release",
		plan: (p) => {
			const built = p.needs(build);
			return {
				built,
				deployed: p.needsIf({ job: deploy, when: succeeded(built) }),
			};
		},
		run: () => {},
	});

	// When: it runs
	const report = (await run({ jobs: { release } })).unwrap();

	// Then: release is blocked by the guarded need, as by any other
	assertEquals(
		report.outcomes.release,
		Blocked([DEPLOY]),
		"a pulled-in need that fails should block its dependent",
	);
});

Deno.test("a guard may read only its own plan's unconditional needs", async (t) => {
	let ran = 0;
	const versionJob = job({
		name: "version",
		run: () => {
			ran += 1;
			return "1.2.0";
		},
	});
	const signJob = job({
		name: "sign",
		run: () => {
			ran += 1;
			return "sig";
		},
	});

	await t.step("a read left out of the plan is a graph error", async () => {
		// Given: a guard reading version, which the plan leaves out
		/** The job whose plan holds the guard. */
		const PUBLISH = "publish";

		ran = 0;
		const publish = job({
			name: PUBLISH,
			plan: (p) => {
				const version = p.needs(versionJob);
				return { sign: p.needsIf({ job: signJob, when: succeeded(version) }) };
			},
			run: () => {},
		});

		// When: it runs
		const result = await run({ jobs: { publish } });

		// Then: UndeclaredGuardRead names the job, the guard and the read,
		// and nothing ran
		assertEquals(
			result.unwrapErr(),
			UndeclaredGuardRead({
				job: PUBLISH,
				guard: "version succeeded",
				read: "version",
			}),
			"a guard reading a need its plan leaves out should be UndeclaredGuardRead",
		);

		assertEquals(ran, 0, "a graph error should run no job");
	});

	await t.step("the same read in the plan works", async () => {
		// Given: the same plan with version in it
		ran = 0;
		const publish = job({
			name: "publish",
			plan: (p) => {
				const version = p.needs(versionJob);
				return {
					version,
					sign: p.needsIf({ job: signJob, when: succeeded(version) }),
				};
			},
			run: (_r, { version, sign }) => `${version} ${sign ?? "unsigned"}`,
		});

		// When: it runs
		const report = (await run({ jobs: { publish } })).unwrap();

		// Then: the guard read version, and sign was pulled in
		assertEquals(
			report.outcomes.publish,
			Succeeded("1.2.0 sig"),
			"a guard reading a need in its plan should pull its job in",
		);

		assertEquals(ran, 2, "both version and the pulled-in sign should run");
	});

	await t.step("a read of another guarded need is a graph error", async () => {
		// Given: a second guard reading the first guard's need
		/** The guarded need the second guard reads. */
		const DOCS = "docs";

		/** The job whose plan holds both guards. */
		const SITE = "site";

		const docs = job({ name: DOCS, run: () => "site" });
		const site = job({
			name: SITE,
			plan: (p) => {
				const version = p.needs(versionJob);
				const documented = p.needsIf({ job: docs, when: succeeded(version) });
				return {
					version,
					documented,
					sign: p.needsIf({ job: signJob, when: succeeded(documented) }),
				};
			},
			run: () => {},
		});

		// When: it runs
		const result = await run({ jobs: { site } });

		// Then: guards run after the unconditional needs, so it's an error
		assertEquals(
			result.unwrapErr(),
			UndeclaredGuardRead({
				job: SITE,
				guard: `${DOCS} succeeded`,
				read: DOCS,
			}),
			"a guard reading another guarded need should be UndeclaredGuardRead",
		);
	});

	await t.step("a guard asking outside its declared reads panics", async () => {
		// Given: a hand-written guard that declares version but reads sign
		/** The job whose guard reads outside its reads. */
		const SNEAKY = "sneaky";

		/** What the guard says it tests. */
		const DESCRIBE = "sign looks fine";

		const sneaky = job({
			name: SNEAKY,
			plan: (p) => {
				const v = p.needs(versionJob);
				const s = p.needs(signJob);
				const when = {
					describe: DESCRIBE,
					reads: [v],
					test: (view: EndView) => view.outcome(s).isSucceeded(),
				};
				return { v, s, extra: p.needsIf({ job: versionJob, when }) };
			},
			run: () => {},
		});

		// When: it runs
		const thrown = await run({ jobs: { sneaky } }).then(
			() => undefined,
			(error: unknown) => error,
		);

		// Then: the run rejects with an UndeclaredGuardRead panic
		assertInstanceOf(
			thrown,
			Panic,
			"a guard reading outside its declared reads should panic",
		);

		assertEquals(
			thrown.name,
			"Panic (job/UndeclaredGuardRead)",
			"the panic should be named after its issue's code",
		);

		assertEquals(
			thrown.message,
			`a guard of job "${SNEAKY}" (${DESCRIBE}) read "sign", which it didn't declare in its reads`,
			"the panic's message should name the job, the guard and the read",
		);

		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			{ code: cause.code(), message: cause.message(), value: cause.value() },
			{
				code: "job/UndeclaredGuardRead",
				message: "A guard read a need it didn't declare in its reads.",
				value: { job: SNEAKY, guard: DESCRIBE, read: "sign" },
			},
			"the issue should be job/UndeclaredGuardRead, naming the job, the guard and the read",
		);
	});
});

Deno.test("runIf decides whether run is called", async (t) => {
	await t.step("failure() runs only when a need is unhealthy", async () => {
		// Given: a notifier over a failing job, and one over a passing job
		const broken = failing("broken");
		const fine = job({ name: "fine", run: () => 1 });
		const notify = job({
			name: "notify",
			plan: (p) => ({ broken: p.needs(broken) }),
			runIf: failure(),
			run: (_r, { broken }) => broken.failed().isSome(),
		});
		const quiet = job({
			name: "quiet",
			plan: (p) => ({ fine: p.needs(fine) }),
			runIf: failure(),
			run: () => true,
		});

		// When: both run
		const report = (await run({ jobs: { notify, quiet } })).unwrap();

		// Then: the notifier ran with the outcome; the other was Skipped
		assertEquals(
			report.outcomes.notify,
			Succeeded(true),
			"a failure() job over an unhealthy need should run, given the outcome",
		);

		assertEquals(
			report.outcomes.quiet,
			Skipped(),
			"a failure() job over healthy needs should be skipped",
		);
	});

	await t.step("always() runs whatever happened, given outcomes", async () => {
		// Given: a cleanup over a failing job
		const broken = failing("broken");
		const cleanup = job({
			name: "cleanup",
			plan: (p) => ({ broken: p.needs(broken) }),
			runIf: always(),
			run: (_r, { broken }) => broken.isFailed(),
		});

		// When: it runs
		const report = (await run({ jobs: { cleanup } })).unwrap();

		// Then: it ran, and saw the failure
		assertEquals(
			report.outcomes.cleanup,
			Succeeded(true),
			"an always() job should run after a failure and see it",
		);
	});

	await t.step("a hand-written runIf gets meta and outcomes", async () => {
		// Given: a predicate over the metadata and the needs' outcomes
		/** What build returns. */
		const OUT_DIR = "dist";

		const kit = defineJobs((_meta: { readonly enabled: boolean }) => ({}));
		const build = kit.job({ name: "build", run: () => OUT_DIR });
		const report = kit.job({
			name: "report",
			plan: (p) => ({ build: p.needs(build) }),
			runIf: ({ meta, needs }) => {
				return meta.enabled && needs.build.isSucceeded();
			},
			run: (_r, { build }) => build.succeeded().unwrap(),
		});

		// When: it runs enabled, then disabled
		const on = (
			await runJobs({ jobs: { report }, meta: { enabled: true } })
		).unwrap();
		const off = (
			await runJobs({ jobs: { report }, meta: { enabled: false } })
		).unwrap();

		// Then: true runs it; false skips it
		assertEquals(
			on.outcomes.report,
			Succeeded(OUT_DIR),
			"a runIf that holds should run the job",
		);

		assertEquals(
			off.outcomes.report,
			Skipped(),
			"a runIf that is false should skip the job",
		);
	});
});

Deno.test("a hand-written runIf that is false after a cancel ends Skipped", async () => {
	// Given: a predicate that declines to run in a cancelled run
	let started = false;
	const careful = job({
		name: "careful",
		runIf: ({ cancelled }) => !cancelled,
		run: () => {
			started = true;
		},
	});

	// When: the run is cancelled before it starts
	const report = (
		await run({ jobs: { careful }, signal: AbortSignal.abort() })
	).unwrap();

	// Then: a false runIf other than success() is Skipped, not Cancelled
	assertEquals(
		report.outcomes.careful,
		Skipped(),
		"a false hand-written runIf after a cancel should end Skipped, not Cancelled",
	);

	assertEquals(started, false, "a job whose runIf is false should never start");
});

Deno.test("a guarded field follows its guard, even when its job ran for another need", async () => {
	// Given: one job needed unconditionally and, in the same plan, guarded by
	// a guard that is false
	/** What build returns. */
	const OUT_DIR = "dist";

	/** What deploy reads for a guarded field left out. */
	const LEFT_OUT = "left out";

	let ran = 0;
	const build = job({
		name: "build",
		run: () => {
			ran += 1;
			return OUT_DIR;
		},
	});
	const deploy = job({
		name: "deploy",
		plan: (p) => {
			const built = p.needs(build);
			return { built, again: p.needsIf({ job: build, when: failed(built) }) };
		},
		run: (_r, { built, again }) => [built, again ?? LEFT_OUT],
	});

	// When: it runs
	const report = (await run({ jobs: { deploy } })).unwrap();

	// Then: build ran once for the plain need, and the guarded field is
	// undefined, since its own guard was false
	assertEquals(
		report.outcomes.deploy,
		Succeeded([OUT_DIR, LEFT_OUT]),
		"the guarded field should be undefined while the plain need gets the value",
	);

	assertEquals(
		ran,
		1,
		"a job needed both plainly and under a guard should run once",
	);
});

Deno.test("under success(), a need's outcome propagates as all() folds it", async () => {
	// Given: a skipped need, and a need on a skipped job
	const skipped = job({ name: "skipped", runIf: failure(), run: () => 1 });
	const after = job({
		name: "after",
		plan: (p) => ({ skipped: p.needs(skipped) }),
		run: () => {},
	});

	// When: it runs
	const report = (await run({ jobs: { after } })).unwrap();

	// Then: the dependent is Skipped, which still passes
	assertEquals(
		report.outcomes.after,
		Skipped(),
		"a dependent of a skipped need should be skipped too",
	);

	assert(report.passed, "a skip should still pass the run");
});

Deno.test("failFast cancels the run when a job fails", async () => {
	// Given: a failing job, a long sibling, a job waiting on it, the failure's
	// dependent, and an always() cleanup
	/** The failing job's name. */
	const BROKEN = "broken";

	/** The long sibling's name. */
	const LONG = "long";

	const events: string[] = [];
	const broken = failing(BROKEN);
	const long = job({ name: LONG, run: (t) => untilAborted(t.signal) });
	const later = job({
		name: "later",
		plan: (p) => ({ long: p.needs(long) }),
		run: () => {},
	});
	const dependent = job({
		name: "dependent",
		plan: (p) => ({ broken: p.needs(broken) }),
		run: () => {},
	});
	const cleanup = job({
		name: "cleanup",
		plan: (p) => ({ later: p.needs(later) }),
		runIf: always(),
		run: (t) => t.signal.aborted,
	});

	// When: running with failFast
	const report = (
		await run({
			jobs: { broken, later, dependent, cleanup },
			failFast: true,
			events,
		})
	).unwrap();

	// Then: the running sibling and its waiting dependent are Cancelled
	assertEquals(
		reached({ report, name: LONG }),
		Cancelled(),
		"failFast should cancel a running sibling",
	);

	assertEquals(
		report.outcomes.later,
		Cancelled(),
		"failFast should cancel a job waiting on the cancelled sibling",
	);

	assert(
		events.includes(`Started ${LONG}`),
		"the long sibling should have started before it was cancelled",
	);

	// Then: the failure's own dependent is Blocked, not Cancelled
	assertEquals(
		report.outcomes.dependent,
		Blocked([BROKEN]),
		"the failure's own dependent should be Blocked, not Cancelled",
	);

	// Then: the cleanup still ran, with its signal already aborted
	assertEquals(
		report.outcomes.cleanup,
		Succeeded(true),
		"an always() cleanup should still run, seeing its signal aborted",
	);

	assertEquals(report.passed, false, "a failure should fail the run");
});

Deno.test("without failFast, siblings of a failure keep running", async () => {
	// Given: a failing job and a slow sibling
	/** How long the sibling takes, in milliseconds. */
	const SLOW_MS = 10;

	const broken = failing("broken");
	const slow = job({
		name: "slow",
		run: async (t) => {
			await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
			return t.signal.aborted;
		},
	});

	// When: running without failFast
	const report = (await run({ jobs: { broken, slow } })).unwrap();

	// Then: the sibling finished, never seeing an abort
	assertEquals(
		report.outcomes.slow,
		Succeeded(false),
		"without failFast, a sibling should finish, never seeing an abort",
	);
});

Deno.test("the run's signal cancels the whole run", async (t) => {
	await t.step(
		"aborted mid-run, running and waiting jobs are cancelled",
		async () => {
			// Given: a job that aborts the run once it starts, a long job, and its dependent
			const controller = new AbortController();
			const trigger = job({
				name: "trigger",
				run: () => controller.abort("stop"),
			});

			/** The long job's name. */
			const LONG = "long";

			const long = job({ name: LONG, run: (t) => untilAborted(t.signal) });
			const after = job({
				name: "after",
				plan: (p) => ({ long: p.needs(long) }),
				run: () => {},
			});

			// When: the run is cancelled from outside
			const report = (
				await run({ jobs: { trigger, after }, signal: controller.signal })
			).unwrap();

			// Then: the trigger finished, the rest are Cancelled, and the run failed
			assertEquals(
				report.outcomes.trigger,
				Succeeded(undefined),
				"the job that aborted the run should still finish",
			);

			assertEquals(
				reached({ report, name: LONG }),
				Cancelled(),
				"a running job should be cancelled by the run's signal",
			);

			assertEquals(
				report.outcomes.after,
				Cancelled(),
				"a job waiting on a cancelled one should be cancelled",
			);

			assertEquals(report.passed, false, "a cancelled run should fail");
		},
	);

	await t.step(
		"aborted before the run, only cancel-proof jobs run",
		async () => {
			// Given: an already-aborted signal, a default job, and three that
			// may run after a cancel
			let started = false;
			const plain = job({
				name: "plain",
				run: () => {
					started = true;
				},
			});
			const cleanup = job({
				name: "cleanup",
				plan: (p) => ({ plain: p.needs(plain) }),
				runIf: always(),
				run: (t) => t.signal.aborted,
			});
			const onCancel = job({
				name: "onCancel",
				runIf: cancelled(),
				run: () => 1,
			});
			const onFailure = job({
				name: "onFailure",
				runIf: failure(),
				run: () => 1,
			});

			// When: running
			const report = (
				await run({
					jobs: { plain, cleanup, onCancel, onFailure },
					signal: AbortSignal.abort(),
				})
			).unwrap();

			// Then: the default job is Cancelled without starting
			assertEquals(
				report.outcomes.plain,
				Cancelled(),
				"a default job under an aborted signal should be Cancelled",
			);

			assertEquals(
				started,
				false,
				"a default job under an aborted signal should never start",
			);

			// Then: always() and cancelled() ran; failure() found nothing unhealthy
			assertEquals(
				report.outcomes.cleanup,
				Succeeded(true),
				"an always() job should run under an aborted signal, seeing it aborted",
			);

			assertEquals(
				report.outcomes.onCancel,
				Succeeded(1),
				"a cancelled() job should run under an aborted signal",
			);

			assertEquals(
				report.outcomes.onFailure,
				Skipped(),
				"a failure() job with nothing unhealthy should be skipped",
			);
		},
	);
});

Deno.test("only the abort itself makes a body Cancelled", async (t) => {
	await t.step("a real bug thrown after the abort is Failed", async () => {
		// Given: a body that throws its own error once the run is aborted
		const controller = new AbortController();
		const buggy = job({
			name: "buggy",
			run: async (t) => {
				controller.abort("stop");
				await Promise.resolve();
				throw new Error(`bug while ${String(t.signal.reason)}`);
			},
		});

		// When: it runs
		const report = (
			await run({ jobs: { buggy }, signal: controller.signal })
		).unwrap();

		// Then: it Failed with the bug, not Cancelled
		assertInstanceOf(
			report.outcomes.buggy.failed().unwrap(),
			Error,
			"a body's own error after the abort should fail the job, not cancel it",
		);
	});

	await t.step("an AbortError after the abort is Cancelled", async () => {
		// Given: a body that rejects with an AbortError once the run is aborted
		const controller = new AbortController();
		const fetcher = job({
			name: "fetcher",
			run: () => {
				controller.abort("stop");
				throw new DOMException("aborted", "AbortError");
			},
		});

		// When: it runs
		const report = (
			await run({ jobs: { fetcher }, signal: controller.signal })
		).unwrap();

		// Then: it is Cancelled
		assertEquals(
			report.outcomes.fetcher,
			Cancelled(),
			"an AbortError after the abort should cancel the job",
		);
	});
});

Deno.test("continueOnError exempts a failure from failFast and the verdict", async () => {
	// Given: an optional job that fails, and a slow sibling
	/** How long the sibling takes, in milliseconds. */
	const SLOW_MS = 10;

	const optional = job({
		name: "optional",
		continueOnError: true,
		run: () => Promise.reject(new Error("flaky")),
	});
	const slow = job({
		name: "slow",
		run: async (t) => {
			await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
			return t.signal.aborted;
		},
	});

	// When: running with failFast
	const report = (
		await run({ jobs: { optional, slow }, failFast: true })
	).unwrap();

	// Then: the sibling never saw an abort, and the run passed
	assertEquals(
		report.outcomes.slow,
		Succeeded(false),
		"a continueOnError failure should not trigger failFast",
	);

	assert(
		report.outcomes.optional.isFailed(),
		"the optional job should still fail",
	);

	assert(
		report.passed,
		"a continueOnError failure should keep the run passing",
	);
});

Deno.test("a job blocked by a continueOnError failure still fails the verdict", async () => {
	// Given: a job that needs an optional failure
	/** The optional job's name. */
	const OPTIONAL = "optional";

	const optional = job({
		name: OPTIONAL,
		continueOnError: true,
		run: (): number => {
			throw new Error("flaky");
		},
	});
	const after = job({
		name: "after",
		plan: (p) => ({ optional: p.needs(optional) }),
		run: () => {},
	});

	// When: it runs
	const report = (await run({ jobs: { after } })).unwrap();

	// Then: the blocked job isn't passing, so neither is the run
	assertEquals(
		report.outcomes.after,
		Blocked([OPTIONAL]),
		"a job needing a continueOnError failure should still be blocked by it",
	);

	assertEquals(report.passed, false, "a blocked job should fail the run");
});

Deno.test("an invalid graph is an Err before anything runs", async (t) => {
	await t.step("two jobs with one name", async () => {
		// Given: two different jobs named "build"
		/** The name both jobs share. */
		const NAME = "build";

		let started = false;
		const first = job({
			name: NAME,
			run: () => {
				started = true;
			},
		});
		const second = job({ name: NAME, run: () => {} });

		// When: both run
		const result = await run({ jobs: { first, second } });

		// Then: DuplicateName, and nothing started
		assertEquals(
			result.unwrapErr(),
			DuplicateName(NAME),
			"two jobs sharing a name should fail with DuplicateName",
		);

		assertEquals(started, false, "an invalid graph should start no job");
	});

	await t.step("a cycle through needs", async () => {
		// Given: a needs b, b needs a
		/** The root's name, which starts and ends the cycle. */
		const A = "a";

		/** The name of the job between. */
		const B = "b";

		const ref: { a?: Job<void, null> } = {};
		const b = job({
			name: B,
			plan: (p) => (ref.a === undefined ? {} : { a: p.needs(ref.a) }),
			run: () => {},
		});
		const a = job({
			name: A,
			plan: (p) => ({ b: p.needs(b) }),
			run: () => {},
		});
		ref.a = a;

		// When: a runs
		const result = await run({ jobs: { a } });

		// Then: the cycle is named, starting and ending with the same job
		assertEquals(
			result.unwrapErr(),
			Cycle([A, B, A]),
			"a cycle should be named, starting and ending with the same job",
		);
	});

	await t.step("a cycle through a guarded need", async () => {
		// Given: a pulls b in conditionally, and b needs a
		const ref: { a?: Job<void, null> } = {};
		const seed = job({ name: "seed", run: () => 1 });
		const b = job({
			name: "b",
			plan: (p) => (ref.a === undefined ? {} : { a: p.needs(ref.a) }),
			run: () => {},
		});
		const a = job({
			name: "a",
			plan: (p) => {
				const s = p.needs(seed);
				return { s, b: p.needsIf({ job: b, when: failed(s) }) };
			},
			run: () => {},
		});
		ref.a = a;

		// When: a runs
		const result = await run({ jobs: { a } });

		// Then: the cycle is found, though the guard would be false
		assert(
			result.isErr(),
			"a cycle through a guarded need should be a graph error",
		);

		assert(
			miniEnum.isolate(result.unwrapErr(), "Cycle"),
			"the graph error should be a Cycle, though the guard would be false",
		);
	});
});

Deno.test("a plan that throws is a bug, rethrown before anything runs", async () => {
	// Given: a job that would run, and a plan that throws
	let started = false;
	const plain = job({
		name: "plain",
		run: () => {
			started = true;
		},
	});
	const planError = new Error("bad plan");
	const broken = job({
		name: "broken",
		plan: (): PlanRecord => {
			throw planError;
		},
		run: () => {},
	});

	// When: they run
	const thrown = await run({ jobs: { plain, broken } }).then(
		() => undefined,
		(error: unknown) => error,
	);

	// Then: the plan's error escaped, and nothing started
	assert(thrown === planError, "a plan's throw should escape runJobs as is");

	assertEquals(started, false, "a throwing plan should start no job");
});

Deno.test("an untyped caller's non-plain plan panics", async () => {
	// Given: a plan typed as a record that is an array at run time
	/** The job whose plan isn't plain. */
	const ARRAY = "array";

	const arrayPlan: PlanRecord = JSON.parse("[1]");
	const array = job({ name: ARRAY, plan: () => arrayPlan, run: () => {} });

	// When: it runs
	const thrown = await run({ jobs: { array } }).then(
		() => undefined,
		(error: unknown) => error,
	);

	// Then: a job/NonPlainPlan panic, holding the job and what its plan returned
	assertInstanceOf(thrown, Panic, "a non-plain plan should panic");

	assertEquals(
		thrown.name,
		"Panic (job/NonPlainPlan)",
		"the panic should be named after its issue's code",
	);

	assertEquals(
		thrown.message,
		`the plan of job "${ARRAY}" must return a plain object`,
		"the panic's message should name the job",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		{ code: cause.code(), message: cause.message(), value: cause.value() },
		{
			code: "job/NonPlainPlan",
			message: "A job's plan must return a plain object.",
			value: { job: ARRAY, plan: arrayPlan },
		},
		"the issue should be job/NonPlainPlan, holding the job and its plan",
	);
});

Deno.test("a hostile non-plain plan still panics with job/NonPlainPlan", async () => {
	// Given: a plan that is a Proxy whose every read and toString throws
	const hostile: PlanRecord = new Proxy(JSON.parse("[]"), {
		get: () => {
			throw new Error("read");
		},
	});
	const array = job({ name: "hostile", plan: () => hostile, run: () => {} });

	// When: it runs
	const thrown = await run({ jobs: { array } }).then(
		() => undefined,
		(error: unknown) => error,
	);

	// Then: building the panic read nothing from the plan, and the issue holds it
	assertInstanceOf(thrown, Panic, "a hostile non-plain plan should panic");

	const cause = readIssue(thrown.cause);

	assertEquals(
		cause?.code(),
		"job/NonPlainPlan",
		"the panic's cause should be a job/NonPlainPlan issue",
	);

	const facts = cause?.value();

	assert(
		typeof facts === "object" &&
			facts !== null &&
			"plan" in facts &&
			facts.plan === hostile,
		"the issue should hold the hostile plan itself",
	);
});

Deno.test("events arrive in order: needs end before dependents start", async () => {
	// Given: build with two steps, test needing build, and a skipped job
	const events: string[] = [];
	const build = job({
		name: "build",
		run: async (t) => {
			await t.step({ name: "compile", run: () => {} });
			await t.step({ name: "bundle", run: () => "out.js" });
			return "dist";
		},
	});
	const test = job({
		name: "test",
		plan: (p) => ({ build: p.needs(build) }),
		run: () => {},
	});
	const deploy = job({ name: "deploy", runIf: failure(), run: () => {} });

	// When: they run
	(await run({ jobs: { test, deploy }, events })).unwrap();

	// Then: each job's own sequence, needs first, and no Started for a skip
	assertEquals(
		events.filter((event) => event.includes("deploy")),
		["Skipped deploy"],
		"a skipped job should report only Skipped, never Started",
	);

	assertEquals(
		events.filter((event) => !event.includes("deploy")),
		[
			"Started build",
			"StepStarted build/compile",
			"StepSucceeded build/compile",
			"StepStarted build/bundle",
			"StepSucceeded build/bundle",
			"Finished build Succeeded",
			"Started test",
			"Finished test Succeeded",
		],
		"each job's events should come in order, a need's ending before its dependent starts",
	);
});

Deno.test("a failing step is reported, then fails its job", async () => {
	// Given: a step that throws
	const events: string[] = [];
	const build = job({
		name: "build",
		run: async (t) => {
			await t.step({
				name: "compile",
				run: () => {
					throw new Error("syntax error");
				},
			});
		},
	});

	// When: it runs
	const report = (await run({ jobs: { build }, events })).unwrap();

	// Then: the step is reported failed, and the job Failed with its error
	assertEquals(
		events,
		[
			"Started build",
			"StepStarted build/compile",
			"StepFailed build/compile",
			"Finished build Failed",
		],
		"a throwing step should be reported failed before its job finishes Failed",
	);

	assert(
		report.outcomes.build.isFailed(),
		"a throwing step should fail its job",
	);
});

Deno.test("a body cancelled mid-step reports the step, then Cancelled", async () => {
	// Given: a body whose step waits on the signal, and a run signal to abort
	const events: string[] = [];
	const controller = new AbortController();
	const deploy = job({
		name: "deploy",
		run: async (t) => {
			await t.step({
				name: "upload",
				run: () => {
					controller.abort("stop");
					return untilAborted(t.signal);
				},
			});
		},
	});

	// When: the run is cancelled during the step
	const report = (
		await run({ jobs: { deploy }, events, signal: controller.signal })
	).unwrap();

	// Then: the step is reported failed, and the job Cancelled, not Failed
	assertEquals(
		events,
		[
			"Started deploy",
			"StepStarted deploy/upload",
			"StepFailed deploy/upload",
			"Cancelled deploy",
		],
		"a step cancelled by the run should be reported failed, then its job Cancelled",
	);

	assertEquals(
		report.outcomes.deploy,
		Cancelled(),
		"a body cancelled mid-step should end Cancelled, not Failed",
	);
});

Deno.test("r.step after the body finished panics", async () => {
	// Given: a body that leaks r.step past its end
	/** The job that leaks its step. */
	const LEAKY = "leaky";

	/** The step called too late. */
	const LATE = "late";

	let late: (() => Promise<unknown>) | undefined;
	const leaky = job({
		name: LEAKY,
		run: (t) => {
			late = () => t.step({ name: LATE, run: () => {} });
		},
	});
	(await run({ jobs: { leaky } })).unwrap();

	// When: the leaked step is called
	const thrown = await late?.().then(
		() => undefined,
		(error: unknown) => error,
	);

	// Then: a job/StepAfterFinish panic, naming the job
	assertInstanceOf(
		thrown,
		Panic,
		"a step after the body finished should panic",
	);

	assertEquals(
		thrown.name,
		"Panic (job/StepAfterFinish)",
		"the panic should be named after its issue's code",
	);

	assertEquals(
		thrown.message,
		`r.step({ name: "${LATE}" }) was called after job "${LEAKY}" finished`,
		"the panic's message should name the step and the job",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		{ code: cause.code(), message: cause.message(), value: cause.value() },
		{
			code: "job/StepAfterFinish",
			message: "A step was called after its job finished.",
			value: { job: LEAKY },
		},
		"the issue should be job/StepAfterFinish, naming the job",
	);
});

Deno.test("a throwing onEvent cancels the run instead of orphaning jobs", async () => {
	// Given: a quick job whose Finished event makes the hook throw, a sibling
	// that waits for its signal, and the caller's signal
	let sawAbort = false;
	const controller = new AbortController();
	let listeners = 0;
	const add = controller.signal.addEventListener.bind(controller.signal);
	const remove = controller.signal.removeEventListener.bind(controller.signal);
	controller.signal.addEventListener = (...args: Parameters<typeof add>) => {
		listeners += 1;
		add(...args);
	};
	controller.signal.removeEventListener = (
		...args: Parameters<typeof remove>
	) => {
		listeners -= 1;
		remove(...args);
	};
	const quick = job({ name: "quick", run: () => 1 });
	const sibling = job({
		name: "sibling",
		run: async (t) => {
			try {
				await untilAborted(t.signal);
			} finally {
				sawAbort = t.signal.aborted;
			}
		},
	});
	const hookError = new Error("hook bug");

	// When: the run's hook throws
	const thrown = await runJobs({
		jobs: { quick, sibling },
		meta: null,
		signal: controller.signal,
		onEvent: (event) => {
			if (miniEnum.isolate(event, "Finished")) throw hookError;
		},
	}).then(
		() => undefined,
		(error: unknown) => error,
	);

	// Then: the sibling saw its signal abort, runJobs rejected with the bug,
	// and no listener leaked onto the caller's signal
	assertEquals(
		sawAbort,
		true,
		"a throwing onEvent should abort the sibling's signal",
	);

	assert(
		thrown === hookError,
		"runJobs should reject with the hook's own error",
	);

	assertEquals(
		listeners,
		0,
		"no listener should be left on the caller's signal",
	);
});

Deno.test("a throwing runIf or guard is a bug: the run winds down, then rethrows", async (t) => {
	for (const where of ["runIf", "guard"] as const) {
		await t.step(`a throwing ${where}`, async () => {
			// Given: a sibling that waits for its signal, and a job whose
			// decision throws
			let sawAbort = false;
			const decisionError = new Error(`${where} bug`);
			const seed = job({ name: "seed", run: () => 1 });
			const sibling = job({
				name: "sibling",
				run: async (t) => {
					try {
						await untilAborted(t.signal);
					} finally {
						sawAbort = t.signal.aborted;
					}
				},
			});
			const decider = job({
				name: "decider",
				plan: (p) => {
					const s = p.needs(seed);
					if (where === "runIf") return { s };
					const when = {
						describe: "throws",
						reads: [s],
						test: (): boolean => {
							throw decisionError;
						},
					};
					return { s, extra: p.needsIf({ job: seed, when }) };
				},
				runIf: () => {
					if (where === "runIf") throw decisionError;
					return true;
				},
				run: () => {},
			});

			// When: they run
			const thrown = await run({ jobs: { sibling, decider } }).then(
				() => undefined,
				(error: unknown) => error,
			);

			// Then: the sibling saw the abort, and runJobs rejected with the bug
			assertEquals(
				sawAbort,
				true,
				"a throwing decision should abort the sibling's signal",
			);

			assert(
				thrown === decisionError,
				"runJobs should reject with the decision's own error",
			);
		});
	}
});

/**
 * `value`, typed as the string an untyped (JavaScript) caller can pass in its
 * place.
 */
function untypedString(value: unknown): string {
	const box: object = { value };
	return Reflect.get(box, "value");
}

/** An object every read of which throws, `toString` included. */
function hostileObject(): object {
	return new Proxy(
		{},
		{
			get: () => {
				throw new Error("get");
			},
			getPrototypeOf: () => {
				throw new Error("getPrototypeOf");
			},
			has: () => {
				throw new Error("has");
			},
			ownKeys: () => {
				throw new Error("ownKeys");
			},
		},
	);
}

/** The panic's code, read from its issue cause. */
function codeOf(thrown: unknown): string | undefined {
	if (!(thrown instanceof Panic)) return undefined;

	return readIssue(thrown.cause)?.code();
}

Deno.test("a misuse panic describes a Symbol or hostile name instead of throwing", async (t) => {
	await t.step(
		"r.step with a Symbol name after the body finished",
		async () => {
			// Given: a body that leaks r.step, called later with a Symbol name
			let late: (() => Promise<unknown>) | undefined;
			const leaky = job({
				name: "leaky",
				run: (r) => {
					late = () => {
						return r.step({
							name: untypedString(Symbol("late")),
							run: () => {},
						});
					};
				},
			});
			(await run({ jobs: { leaky } })).unwrap();

			// When: the leaked step is called
			const thrown = await late?.().then(
				() => undefined,
				(error: unknown) => error,
			);

			// Then: a job/StepAfterFinish panic, whose message describes the Symbol
			assertInstanceOf(thrown, Panic, "the late step should panic");

			assertEquals(
				thrown.message,
				'r.step({ name: "Symbol(late)" }) was called after job "leaky" finished',
				"the message should describe the Symbol name",
			);

			assertEquals(
				codeOf(thrown),
				"job/StepAfterFinish",
				"the cause should be a job/StepAfterFinish issue",
			);
		},
	);

	await t.step(
		"r.step with a hostile name after the body finished",
		async () => {
			// Given: a body that leaks r.step, called later with a hostile name
			let late: (() => Promise<unknown>) | undefined;
			const leaky = job({
				name: "leaky",
				run: (r) => {
					late = () => {
						return r.step({
							name: untypedString(hostileObject()),
							run: () => {},
						});
					};
				},
			});
			(await run({ jobs: { leaky } })).unwrap();

			// When: the leaked step is called
			const thrown = await late?.().then(
				() => undefined,
				(error: unknown) => error,
			);

			// Then: still a job/StepAfterFinish panic
			assertInstanceOf(thrown, Panic, "the late step should panic");

			assertEquals(
				codeOf(thrown),
				"job/StepAfterFinish",
				"the cause should be a job/StepAfterFinish issue",
			);
		},
	);

	await t.step("a non-plain plan of a job with a Symbol name", async () => {
		// Given: a job named by a Symbol whose plan is an array
		const arrayPlan: PlanRecord = JSON.parse("[1]");
		const array = job({
			name: untypedString(Symbol("array")),
			plan: () => arrayPlan,
			run: () => {},
		});

		// When: it runs
		const thrown = await run({ jobs: { array } }).then(
			() => undefined,
			(error: unknown) => error,
		);

		// Then: a job/NonPlainPlan panic, whose message describes the Symbol
		assertInstanceOf(thrown, Panic, "a non-plain plan should panic");

		assertEquals(
			thrown.message,
			'the plan of job "Symbol(array)" must return a plain object',
			"the message should describe the Symbol name",
		);

		assertEquals(
			codeOf(thrown),
			"job/NonPlainPlan",
			"the cause should be a job/NonPlainPlan issue",
		);
	});

	await t.step("a non-plain plan of a job with a hostile name", async () => {
		// Given: a job named by a hostile object whose plan is an array
		const arrayPlan: PlanRecord = JSON.parse("[1]");
		const array = job({
			name: untypedString(hostileObject()),
			plan: () => arrayPlan,
			run: () => {},
		});

		// When: it runs
		const thrown = await run({ jobs: { array } }).then(
			() => undefined,
			(error: unknown) => error,
		);

		// Then: still a job/NonPlainPlan panic
		assertInstanceOf(thrown, Panic, "a non-plain plan should panic");

		assertEquals(
			codeOf(thrown),
			"job/NonPlainPlan",
			"the cause should be a job/NonPlainPlan issue",
		);
	});
});

Deno.test("failFast and the built-in guards describe a Symbol or hostile name instead of throwing", async (t) => {
	/** The names an untyped caller can pass in place of a string. */
	const NAMES = [
		{ kind: "Symbol", name: () => untypedString(Symbol("build")) },
		{ kind: "hostile object", name: () => untypedString(hostileObject()) },
	];

	for (const { kind, name } of NAMES) {
		await t.step(`failFast after a job with a ${kind} name fails`, async () => {
			// Given: a failing job with that name
			const broken = job({
				name: name(),
				run: (): string => {
					throw new Error("broke");
				},
			});

			// When: running with failFast
			const report = await run({ jobs: { broken }, failFast: true });

			// Then: the run settles with the job Failed, rather than rejecting
			assert(
				report.unwrap().outcomes.broken.isFailed(),
				"the job should end Failed, and the run should settle",
			);
		});

		await t.step(`the built-in guards over a job with a ${kind} name`, () => {
			// Given: a job needing that one, under each built-in guard
			const build = job({ name: name(), run: () => "dist" });
			const deploy = job({ name: "deploy", run: () => {} });
			const release = job({
				name: "release",
				plan: (p) => {
					const built = p.needs(build);
					return {
						built,
						onSuccess: p.needsIf({ job: deploy, when: succeeded(built) }),
						onFailure: p.needsIf({ job: deploy, when: failed(built) }),
						onStable: p.needsIf({
							job: deploy,
							when: succeededWith({
								need: built,
								where: () => true,
								describe: untypedString(Symbol("stable")),
							}),
						}),
					};
				},
				run: () => {},
			});

			// When: planning it
			const graph = planJobs({ jobs: { release }, meta: null });

			// Then: planning succeeds, and each guard describes the name as text
			const whens = graph
				.unwrap()
				.jobs.get("release")
				?.needs.map((need) => need.when)
				.filter((when) => when !== undefined);
			// {}

			assertEquals(
				whens?.length,
				3,
				"each built-in guard should have a description",
			);

			assert(
				whens?.every((when) => typeof when === "string"),
				"each guard's description should be text",
			);
		});
	}

	await t.step("the guard texts spell a Symbol name out", () => {
		// Given: a Symbol-named job, needed under each built-in guard
		const build = job({ name: untypedString(Symbol("build")), run: () => 1 });
		const deploy = job({ name: "deploy", run: () => {} });
		const release = job({
			name: "release",
			plan: (p) => {
				const built = p.needs(build);
				return {
					built,
					onSuccess: p.needsIf({ job: deploy, when: succeeded(built) }),
					onFailure: p.needsIf({ job: deploy, when: failed(built) }),
					onStable: p.needsIf({
						job: deploy,
						when: succeededWith({
							need: built,
							where: () => true,
							describe: untypedString(Symbol("stable")),
						}),
					}),
				};
			},
			run: () => {},
		});

		// When: planning it
		const whens = planJobs({ jobs: { release }, meta: null })
			.unwrap()
			.jobs.get("release")
			?.needs.map((need) => need.when);
		// {}

		// Then: each description names the Symbol by its description
		assertEquals(
			whens,
			[
				undefined,
				"Symbol(build) succeeded",
				"Symbol(build) failed",
				"Symbol(build) succeeded with Symbol(stable)",
			],
			"each guard should describe the Symbol name as text",
		);
	});
});
