/**
 * The context factory and per-job cleanup: each job that starts gets its
 * own context, built from the run's metadata just before its `run`, and its
 * own cleanup stack, shared by the factory and `run`, disposed once `run`
 * settles.
 */

import * as miniEnum from "@sekhmet/enum/core/mini";
import { readIssue } from "@sekhmet/issue/issue";
import {
	always,
	Blocked,
	Cancelled,
	defineJobs,
	failure,
	type JobEvent,
	runJobs,
	Skipped,
	Succeeded,
} from "@sekhmet/job";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";

interface Meta {
	/** Where the factory records each job it built a context for */
	readonly built: string[];
}

/** A kit whose factory records its calls and gives each job a fresh log. */
function recordingKit() {
	return defineJobs((meta: Meta, { job }) => {
		meta.built.push(job);
		const log: string[] = [];
		return { job, log };
	});
}

Deno.test("each job that starts builds its own context, once", async () => {
	// Given: two jobs that each write to their context, one needing the other
	/** The first job's name. */
	const FIRST = "first";

	/** The second job's name. */
	const SECOND = "second";

	/** What the first job writes to its context. */
	const FIRST_WROTE = "first wrote";

	/** What the second job writes to its context. */
	const SECOND_WROTE = "second wrote";

	const { job } = recordingKit();
	const first = job({
		name: FIRST,
		run: (r) => {
			r.ctx.log.push(FIRST_WROTE);
			return [...r.ctx.log];
		},
	});
	const second = job({
		name: SECOND,
		plan: (p) => ({ first: p.needs(first) }),
		run: (r) => {
			r.ctx.log.push(SECOND_WROTE);
			return [...r.ctx.log];
		},
	});
	const meta: Meta = { built: [] };

	// When: both run, second reached through two roots
	const report = (
		await runJobs({ jobs: { second, again: second, first }, meta })
	).unwrap();

	// Then: each job saw only its own writes, and each context was built once
	assertEquals(
		report.outcomes.first,
		Succeeded([FIRST_WROTE]),
		"first should see only its own write in its context",
	);

	assertEquals(
		report.outcomes.second,
		Succeeded([SECOND_WROTE]),
		"second should see only its own write, not first's",
	);

	assertEquals(
		[...meta.built].sort(),
		[FIRST, SECOND],
		"each job's context should be built once, though second is reached twice",
	);
});

Deno.test("the factory gets the run's meta and the job's name", async () => {
	// Given: a job whose run reads the context the factory made
	const { job } = recordingKit();

	/** The job's display name. */
	const NAME = "named";

	const named = job({ name: NAME, run: (r) => r.ctx.job });
	const meta: Meta = { built: [] };

	// When: it runs
	const report = (await runJobs({ jobs: { named }, meta })).unwrap();

	// Then: the factory was called with the job's display name
	assertEquals(
		report.outcomes.named,
		Succeeded(NAME),
		"the factory should get the job's display name",
	);

	assertEquals(
		meta.built,
		[NAME],
		"the factory should be called once, for the one job",
	);
});

Deno.test("r.meta is the value runJobs was given", async () => {
	// Given: a job returning its meta
	const { job } = recordingKit();
	const echo = job({ name: "echo", run: (r) => r.meta });
	const meta: Meta = { built: [] };

	// When: it runs
	const report = (await runJobs({ jobs: { echo }, meta })).unwrap();

	// Then: it is the same object
	assertStrictEquals(
		report.outcomes.echo.succeeded().unwrap(),
		meta,
		"r.meta should be the very value runJobs was given",
	);
});

Deno.test("a job that never starts never builds a context", async () => {
	// Given: a failing job, a dependent it blocks, and a failure() job it skips
	/** The failing job's name. */
	const BROKEN = "broken";

	/** The name of the succeeding job the failure() job needs. */
	const OK = "ok";

	const { job } = recordingKit();
	const broken = job({
		name: BROKEN,
		run: () => {
			throw new Error("broke");
		},
	});
	const blocked = job({
		name: "blocked",
		plan: (p) => ({ broken: p.needs(broken) }),
		run: () => {},
	});
	const ok = job({ name: OK, run: () => {} });
	const skipped = job({
		name: "skipped",
		plan: (p) => ({ ok: p.needs(ok) }),
		runIf: failure(),
		run: () => {},
	});
	const meta: Meta = { built: [] };

	// When: they run
	const report = (await runJobs({ jobs: { blocked, skipped }, meta })).unwrap();

	// Then: only the jobs that started built a context
	assertEquals(
		report.outcomes.blocked,
		Blocked([BROKEN]),
		"a dependent of a failed job should be blocked by it",
	);

	assertEquals(
		report.outcomes.skipped,
		Skipped(),
		"a failure() job whose needs succeeded should be skipped",
	);

	assertEquals(
		[...meta.built].sort(),
		[BROKEN, OK],
		"only the jobs that started should build a context",
	);
});

Deno.test("a job cancelled before it starts never builds a context", async (t) => {
	await t.step("by failFast, after a sibling fails", async () => {
		// Given: a failing job, a long sibling, and a job waiting on the sibling
		/** The failing job's name. */
		const BROKEN = "broken";

		/** The long sibling's name. */
		const LONG = "long";

		const { job } = recordingKit();
		const broken = job({
			name: BROKEN,
			run: () => {
				throw new Error("broke");
			},
		});
		const long = job({ name: LONG, run: (r) => untilAborted(r.signal) });
		const later = job({
			name: "later",
			plan: (p) => ({ long: p.needs(long) }),
			run: () => {},
		});
		const meta: Meta = { built: [] };

		// When: they run with failFast
		const report = (
			await runJobs({ jobs: { broken, later }, meta, failFast: true })
		).unwrap();

		// Then: later was cancelled before it started, and built no context
		assertEquals(
			report.outcomes.later,
			Cancelled(),
			"a job waiting on a sibling should be cancelled by failFast before it starts",
		);

		assertEquals(
			[...meta.built].sort(),
			[BROKEN, LONG],
			"a job cancelled before it starts should build no context",
		);
	});

	await t.step("by a signal aborted before the run", async () => {
		// Given: a default job and an already-aborted signal
		const { job } = recordingKit();
		const plain = job({ name: "plain", run: () => {} });
		const meta: Meta = { built: [] };

		// When: the run starts
		const report = (
			await runJobs({
				jobs: { plain },
				meta,
				signal: AbortSignal.abort(new Error("stop")),
			})
		).unwrap();

		// Then: the job is Cancelled and the factory was never called
		assertEquals(
			report.outcomes.plain,
			Cancelled(),
			"a job under an already-aborted signal should be cancelled",
		);

		assertEquals(
			meta.built,
			[],
			"a run aborted before it starts should build no context",
		);
	});
});

Deno.test("a factory that throws fails its job, and only its job", async () => {
	// Given: a factory that throws for one job
	/** The job whose factory throws. */
	const DOOMED = "doomed";

	/** The other job's name, and what it returns. */
	const FINE = "fine";

	const boom = new Error("no connection");
	const { job } = defineJobs((_meta: null, { job }) => {
		if (job === DOOMED) throw boom;
		return {};
	});
	let ran = false;
	const doomed = job({
		name: DOOMED,
		run: () => {
			ran = true;
		},
	});
	const fine = job({ name: FINE, run: () => FINE });

	// When: both run
	const report = (
		await runJobs({ jobs: { doomed, fine }, meta: null })
	).unwrap();

	// Then: the doomed job failed with the throw, before its run; fine ran
	assert(
		report.outcomes.doomed.isFailed(),
		"a job whose factory throws should fail",
	);

	assertStrictEquals(
		report.outcomes.doomed.failed().unwrap(),
		boom,
		"the failure should be the factory's own throw",
	);

	assertEquals(ran, false, "a job whose factory throws should never run");

	assertEquals(
		report.outcomes.fine,
		Succeeded(FINE),
		"a factory's throw should fail only its own job",
	);
});

/** Rejects with the signal's reason once it aborts. */
function untilAborted(signal: AbortSignal): Promise<never> {
	return new Promise((_, reject) => {
		if (signal.aborted) reject(signal.reason);
		signal.addEventListener("abort", () => reject(signal.reason), {
			once: true,
		});
	});
}

/** An event as one line: its kind and its job. */
function line(event: JobEvent): string {
	return miniEnum.match(event)({
		Started: ({ job }) => `Started ${job}`,
		StepStarted: ({ job, step }) => `StepStarted ${job}/${step}`,
		StepSucceeded: ({ job, step }) => `StepSucceeded ${job}/${step}`,
		StepFailed: ({ job, step }) => `StepFailed ${job}/${step}`,
		Finished: ({ job }) => `Finished ${job}`,
		Skipped: ({ job }) => `Skipped ${job}`,
		Blocked: ({ job }) => `Blocked ${job}`,
		Cancelled: ({ job }) => `Cancelled ${job}`,
	});
}

/** A kit whose factory registers one cleanup per job, recording into `log`. */
function cleaningKit() {
	return defineJobs((meta: { readonly log: string[] }, { job, cleanup }) => {
		cleanup.defer(() => {
			meta.log.push(`dispose ${job} factory`);
		});
		return { log: meta.log };
	});
}

Deno.test("cleanup disposes LIFO, the factory's registrations last", async () => {
	// Given: a factory registering two cleanups, and a run registering one
	/** What the factory's first cleanup records. */
	const FACTORY_FIRST = "factory first";

	/** The value the factory adopts. */
	const POOL = "pool";

	/** What the run's resource records when disposed. */
	const RUN_RESOURCE = "run's resource";

	/** What the run records. */
	const RUN = "run";

	const log: string[] = [];
	const { job } = defineJobs(
		(meta: { readonly log: string[] }, { cleanup }) => {
			cleanup.defer(() => {
				meta.log.push(FACTORY_FIRST);
			});
			cleanup.adopt(POOL, (pool) => {
				meta.log.push(`factory second (${pool})`);
			});
			return {};
		},
	);
	const work = job({
		name: "work",
		run: (r) => {
			r.cleanup.use({
				[Symbol.dispose]: () => {
					r.meta.log.push(RUN_RESOURCE);
				},
			});
			r.meta.log.push(RUN);
		},
	});

	// When: it runs
	const report = (await runJobs({ jobs: { work }, meta: { log } })).unwrap();

	// Then: the run's resource went first, then the factory's, in reverse
	assertEquals(
		report.outcomes.work,
		Succeeded(undefined),
		"the job should succeed",
	);

	assertEquals(
		log,
		[RUN, RUN_RESOURCE, `factory second (${POOL})`, FACTORY_FIRST],
		"cleanups should be disposed last in first out, the factory's last",
	);
});

Deno.test("cleanup runs however run settles", async (t) => {
	await t.step("on success and on failure", async () => {
		// Given: one job that succeeds and one that throws
		const log: string[] = [];
		const { job } = cleaningKit();

		/** The succeeding job's value. */
		const OK = "ok";

		const fine = job({ name: "fine", run: () => OK });
		const broken = job({
			name: "broken",
			run: () => {
				throw new Error("broke");
			},
		});

		// When: both run
		const report = (
			await runJobs({ jobs: { fine, broken }, meta: { log } })
		).unwrap();

		// Then: both disposed, and the failure is the body's own error
		assertEquals(
			report.outcomes.fine,
			Succeeded(OK),
			"the succeeding job should keep its value",
		);

		assert(
			report.outcomes.broken.isFailed(),
			"the throwing job should fail with the body's error",
		);

		assertEquals(
			[...log].sort(),
			["dispose broken factory", "dispose fine factory"],
			"both jobs' cleanups should be disposed, success and failure alike",
		);
	});

	await t.step("on cancellation, and for always() jobs after it", async () => {
		// Given: a long job, and an always() job that needs it
		/** How long before the run is cancelled, in milliseconds. */
		const CANCEL_AFTER_MS = 5;

		/** The long job's name. */
		const LONG = "long";

		const log: string[] = [];
		const { job } = cleaningKit();
		const long = job({
			name: LONG,
			run: (r) => untilAborted(r.signal),
		});
		const after = job({
			name: "after",
			plan: (p) => ({ long: p.needs(long) }),
			runIf: always(),
			run: (r, { long }) => {
				r.cleanup.defer(() => {
					r.meta.log.push(`after saw ${r.signal.aborted ? "abort" : "none"}`);
				});
				return long.isCancelled();
			},
		});
		const controller = new AbortController();
		setTimeout(() => controller.abort(new Error("stop")), CANCEL_AFTER_MS);

		// When: the run is cancelled while long runs
		const report = (
			await runJobs({
				jobs: { after },
				meta: { log },
				signal: controller.signal,
			})
		).unwrap();

		// Then: long ended Cancelled and was disposed; after ran and was disposed
		assertEquals(
			report.all.get(LONG),
			Cancelled(),
			"the long job should end Cancelled",
		);

		assertEquals(
			report.outcomes.after,
			Succeeded(true),
			"the always() job should run after the cancel and see its need cancelled",
		);

		assertEquals(
			log,
			["dispose long factory", "after saw abort", "dispose after factory"],
			"the cancelled job and the always() job should each be disposed, in order",
		);
	});
});

Deno.test("disposal ends before the terminal event and any dependent", async () => {
	// Given: a job with a slow async cleanup, and a dependent
	/** How long first's cleanup takes, in milliseconds. */
	const CLEANUP_MS = 5;

	/** What first's cleanup records. */
	const FIRST_DISPOSED = "first disposed";

	const log: string[] = [];
	const { job } = defineJobs((meta: { readonly log: string[] }) => meta);
	const first = job({
		name: "first",
		run: (r) => {
			r.cleanup.defer(async () => {
				await new Promise((resolve) => setTimeout(resolve, CLEANUP_MS));
				r.ctx.log.push(FIRST_DISPOSED);
			});
			return "value";
		},
	});
	const second = job({
		name: "second",
		plan: (p) => ({ first: p.needs(first) }),
		run: (r, { first }) => {
			r.ctx.log.push(`second got ${first}`);
		},
	});

	// When: they run, logging events beside the cleanup
	(
		await runJobs({
			jobs: { second },
			meta: { log },
			onEvent: (event) => {
				log.push(line(event));
			},
		})
	).unwrap();

	// Then: first was disposed before its Finished, and before second started
	assertEquals(
		log,
		[
			"Started first",
			FIRST_DISPOSED,
			"Finished first",
			"Started second",
			"second got value",
			"Finished second",
		],
		"first should be disposed before its Finished event and before second starts",
	);
});

Deno.test("runJobs resolves only once every job is disposed", async () => {
	// Given: a job whose cleanup takes a while
	/** How long the cleanup takes, in milliseconds. */
	const CLEANUP_MS = 5;

	let disposed = false;
	const { job } = defineJobs(() => ({}));
	const slow = job({
		name: "slow",
		run: (r) => {
			r.cleanup.defer(async () => {
				await new Promise((resolve) => setTimeout(resolve, CLEANUP_MS));
				disposed = true;
			});
		},
	});

	// When: the run resolves
	await runJobs({ jobs: { slow }, meta: null });

	// Then: the cleanup had finished
	assert(disposed, "runJobs should resolve only after every cleanup finished");
});

Deno.test("a cleanup that throws fails its job", async (t) => {
	await t.step("after a successful body", async () => {
		// Given: a body that succeeds, and a cleanup that throws
		const close = new Error("close failed");
		const { job } = defineJobs(() => ({}));
		const leaky = job({
			name: "leaky",
			run: (r) => {
				r.cleanup.defer(() => {
					throw close;
				});
				return "value";
			},
		});

		// When: it runs
		const report = (await runJobs({ jobs: { leaky }, meta: null })).unwrap();

		// Then: the job is Failed with the cleanup's error, and the run fails
		assertStrictEquals(
			report.outcomes.leaky.failed().unwrap(),
			close,
			"a cleanup's throw after a successful body should be the job's error",
		);

		assertEquals(report.passed, false, "a cleanup's throw should fail the run");
	});

	await t.step("keeping the body's error as suppressed", async () => {
		// Given: a body that throws, and a cleanup that throws too
		const body = new Error("body broke");
		const close = new Error("close failed");
		const { job } = defineJobs(() => ({}));
		const doubly = job({
			name: "doubly",
			run: (r) => {
				r.cleanup.defer(() => {
					throw close;
				});
				throw body;
			},
		});

		// When: it runs
		const report = (await runJobs({ jobs: { doubly }, meta: null })).unwrap();

		// Then: the error is a SuppressedError: the cleanup's over the body's
		const error = report.outcomes.doubly.failed().unwrap();

		assertInstanceOf(
			error,
			SuppressedError,
			"a cleanup's throw over a body's throw should be a SuppressedError",
		);

		assertStrictEquals(
			error.error,
			close,
			"the cleanup's throw should be the outer error",
		);

		assertStrictEquals(
			error.suppressed,
			body,
			"the body's throw should be suppressed",
		);
	});

	await t.step("chaining several cleanup errors", async () => {
		// Given: a body that throws, and two cleanups that throw
		const body = new Error("body");
		const early = new Error("registered first");
		const late = new Error("registered last");
		const { job } = defineJobs(() => ({}));
		const chained = job({
			name: "chained",
			run: (r) => {
				r.cleanup.defer(() => {
					throw early;
				});
				r.cleanup.defer(() => {
					throw late;
				});
				throw body;
			},
		});

		// When: it runs
		const report = (await runJobs({ jobs: { chained }, meta: null })).unwrap();

		// Then: each later disposal's error wraps the one before
		const outer = report.outcomes.chained.failed().unwrap();

		assertInstanceOf(
			outer,
			SuppressedError,
			"several cleanup throws should chain as a SuppressedError",
		);

		assertStrictEquals(
			outer.error,
			early,
			"the cleanup disposed last (registered first) should be outermost",
		);
		const inner = outer.suppressed;

		assertInstanceOf(
			inner,
			SuppressedError,
			"the next cleanup's throw should be a SuppressedError too",
		);

		assertStrictEquals(
			inner.error,
			late,
			"the cleanup disposed first (registered last) should be inner",
		);

		assertStrictEquals(
			inner.suppressed,
			body,
			"the body's throw should be innermost",
		);
	});

	await t.step("even when the body was cancelled", async () => {
		// Given: a body cancelled by the run's signal, and a cleanup that throws
		/** How long before the run is cancelled, in milliseconds. */
		const CANCEL_AFTER_MS = 5;

		const close = new Error("close failed");
		const reason = new Error("stop");
		const { job } = defineJobs(() => ({}));
		const cancelled = job({
			name: "cancelled",
			run: (r) => {
				r.cleanup.defer(() => {
					throw close;
				});
				return untilAborted(r.signal);
			},
		});
		const controller = new AbortController();
		setTimeout(() => controller.abort(reason), CANCEL_AFTER_MS);

		// When: the run is cancelled
		const report = (
			await runJobs({
				jobs: { cancelled },
				meta: null,
				signal: controller.signal,
			})
		).unwrap();

		// Then: Failed, the abort kept as the suppressed error
		const error = report.outcomes.cancelled.failed().unwrap();

		assertInstanceOf(
			error,
			SuppressedError,
			"a cleanup's throw over a cancelled body should be a SuppressedError",
		);

		assertStrictEquals(
			error.error,
			close,
			"the cleanup's throw should be the outer error",
		);

		assertStrictEquals(
			error.suppressed,
			reason,
			"the abort reason should be suppressed",
		);
	});

	await t.step("which continueOnError forgives, as any failure", async () => {
		// Given: a continueOnError job whose cleanup throws
		const { job } = defineJobs(() => ({}));
		const tolerated = job({
			name: "tolerated",
			continueOnError: true,
			run: (r) => {
				r.cleanup.defer(() => {
					throw new Error("close failed");
				});
			},
		});

		// When: it runs
		const report = (
			await runJobs({ jobs: { tolerated }, meta: null })
		).unwrap();

		// Then: it failed, but the run passes
		assert(
			report.outcomes.tolerated.isFailed(),
			"a job whose cleanup throws should fail",
		);

		assert(
			report.passed,
			"continueOnError should keep the run passing despite the cleanup's throw",
		);
	});
});

Deno.test("r.cleanup.use disposes sync, async and absent resources", async () => {
	// Given: a run using a sync resource, an async one and null
	/** What the sync resource records when disposed. */
	const SYNC = "sync";

	/** What the async resource records when disposed. */
	const ASYNC = "async";

	const log: string[] = [];
	const { job } = defineJobs((meta: { readonly log: string[] }) => meta);
	const work = job({
		name: "work",
		run: (r) => {
			r.cleanup.use({
				[Symbol.dispose]: () => {
					r.ctx.log.push(SYNC);
				},
			});
			r.cleanup.use({
				[Symbol.asyncDispose]: async () => {
					await Promise.resolve();
					r.ctx.log.push(ASYNC);
				},
			});
			r.cleanup.use(null);
		},
	});

	// When: it runs
	const report = (await runJobs({ jobs: { work }, meta: { log } })).unwrap();

	// Then: both were disposed, last used first
	assertEquals(
		report.outcomes.work,
		Succeeded(undefined),
		"the job should succeed",
	);

	assertEquals(
		log,
		[ASYNC, SYNC],
		"every used resource should be disposed, last used first",
	);
});

Deno.test("registering a cleanup after the job's disposal panics", async () => {
	// Given: a body that leaks r.cleanup past its end
	let late: (() => void) | undefined;
	const { job } = defineJobs(() => ({}));
	const leaky = job({
		name: "leaky",
		run: (r) => {
			late = () => r.cleanup.defer(() => {});
		},
	});
	(await runJobs({ jobs: { leaky }, meta: null })).unwrap();

	// When: the leaked cleanup is used
	const register = (): void => late?.();

	// Then: a job/CleanupAfterDispose panic, naming the method
	const thrown = assertThrows(
		register,
		Panic,
		undefined,
		"registering on a job's cleanup after its disposal should panic",
	);

	assertEquals(
		thrown.name,
		"Panic (job/CleanupAfterDispose)",
		"the panic should be named after its issue's code",
	);

	assertEquals(
		readIssue(thrown.cause)?.value(),
		{ method: "defer" },
		"the issue should name the method misused",
	);
});

Deno.test("a factory that throws after registering disposes what it registered", async () => {
	// Given: a factory that opens something, registers it, then throws
	/** What the factory's registration records when disposed. */
	const CLOSED = "closed";

	const log: string[] = [];
	const boom = new Error("half-built");
	const { job } = defineJobs(
		(meta: { readonly log: string[] }, { cleanup }) => {
			cleanup.defer(() => {
				meta.log.push(CLOSED);
			});
			throw boom;
		},
	);
	const doomed = job({
		name: "doomed",
		run: (r) => {
			r.meta.log.push("ran");
		},
	});

	// When: it runs
	const report = (await runJobs({ jobs: { doomed }, meta: { log } })).unwrap();

	// Then: the job failed with the factory's throw, after closing what it opened
	assertStrictEquals(
		report.outcomes.doomed.failed().unwrap(),
		boom,
		"the job should fail with the factory's throw",
	);

	assertEquals(
		log,
		[CLOSED],
		"the factory's registration should be disposed though it threw",
	);
});
