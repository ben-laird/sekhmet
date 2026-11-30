/**
 * A config-driven deploy pipeline, end to end. An app reads its deploy
 * config from raw JSON with `@sekhmet/schema`; the config leaves out the
 * registry URL, so that becomes an `@sekhmet/issue` issue, handled with the
 * default registry. A `@sekhmet/job` graph builds and tests the image, then
 * rolls it out target by target, one `family` job per target of the
 * config's `@sekhmet/matrix` of stages and regions. Each deploy starts a
 * connection `Resource` that the app's `@sekhmet/lifetime` lifetime adopts,
 * and pushes the image to a registry that fails its first pushes: the push
 * is a `fromPromise` recovery behind an `@sekhmet/breaker` breaker on a fake
 * clock, which answers with the image cached on a mirror (`FailedOpen`, from
 * `@sekhmet/enum`) while it is open. An `always()` report job runs last,
 * then the app ends "done", releasing the connections last opened first.
 * Every value handed back is a main one (`@sekhmet/vow`'s `Vow`,
 * `@sekhmet/panic`'s `Outcome`, and the rest), and nothing panics.
 */

import {
	Breaker,
	BreakerState,
	Closed,
	consecutiveFailures,
	cooldown,
	type GuardError,
	type Turnaway,
} from "@sekhmet/breaker";
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { Attempt, Handled } from "@sekhmet/issue/attempt";
import { type Issue, issue } from "@sekhmet/issue/issue";
import { fromPromise, Recovery, succeed } from "@sekhmet/issue/recovery";
import {
	always,
	defineJobs,
	type Job,
	JobEnd,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import { type Adoption, Lifetime, Resource } from "@sekhmet/lifetime";
import { Adopted } from "@sekhmet/lifetime/adoption";
import { matrix } from "@sekhmet/matrix";
import { Outcome } from "@sekhmet/panic/outcome";
import { object } from "@sekhmet/schema/composites";
import { fromError, type Issues, Schema } from "@sekhmet/schema/core";
import { Custom } from "@sekhmet/schema/issue";
import type * as issueMini from "@sekhmet/schema/issue/mini";
import { string } from "@sekhmet/schema/primitives";
import { Vow } from "@sekhmet/vow";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "done";

/** The cause the app ends with once the pipeline has run. */
const DONE: AppCause = "done";

/** The deploy config: two stages over two regions, with no registry URL. */
const DEPLOY_CONFIG = {
	app: "shop",
	version: "1.4.0",
	stages: ["canary", "prod"],
	regions: ["eu", "us"],
};

/** {@linkcode DEPLOY_CONFIG} as the app reads it, raw JSON. */
const RAW_CONFIG = JSON.stringify(DEPLOY_CONFIG);

/** The file the config is read from, the missing-registry issue's value. */
const CONFIG_PATH = "deploy.json";

/** The missing-registry issue's permanent code. */
const NO_REGISTRY_URL = "config/NoRegistryUrl";

/** The registry the pipeline pushes to when the config names none. */
const DEFAULT_REGISTRY = "registry.internal";

/** The mirror that caches every image the registry has served. */
const MIRROR = "mirror.internal";

/** Why the flaky registry fails a push. */
const REGISTRY_UNAVAILABLE = "registry/Unavailable";

/** A reference a target pulls its image from: `<host>/<app>:<version>`. */
type ImageRef = string;

/** What a deploy asks the registry for: the image, for one target. */
interface PushRequest {
	/** The target the image is pushed for */
	readonly target: string;
	/** The image to push, `<app>:<version>` */
	readonly image: string;
}

/** A target's open connection, the value its `Resource` acquires. */
interface Connection {
	/** The target the connection reaches */
	readonly target: string;
}

/** What a deploy job returns: the target, and where it pulled its image. */
interface Deployment {
	/** The target deployed to */
	readonly target: string;
	/** Where the target pulled the image from */
	readonly ref: ImageRef;
}

/** The guarded push, as the deploy jobs call it. */
type GuardedPush = Recovery<PushRequest, ImageRef, GuardError<unknown, never>>;

/**
 * A schema from JSON text to `unknown`, which fails with `Issues` where
 * `JSON.parse` would throw, as schema's JSON recipe wraps it. A schema holds
 * mini issues; `parse` hands them out as main ones.
 */
function jsonText(): Schema<string, unknown, Issues<issueMini.SchemaIssue>> {
	return new Schema({
		parse: (text: string) => {
			try {
				return Ok<unknown, Issues<issueMini.SchemaIssue>>(JSON.parse(text));
			} catch {
				const invalid = Custom({ input: text, message: "Invalid JSON" });
				return Err<unknown, Issues<issueMini.SchemaIssue>>(fromError(invalid));
			}
		},
	});
}

/**
 * The deploy config's schema: raw JSON naming the app, its version, the
 * stages and regions to roll out to, and an optional registry URL.
 */
function deployConfigSchema() {
	return jsonText().pipe(
		object({
			shape: {
				app: string({ minLength: 1 }),
				version: string({ minLength: 1 }),
				stages: string().array(),
				regions: string().array(),
				registryUrl: { schema: string({ minLength: 1 }), key: "optional" },
			},
		}),
	);
}

/** A fresh, unhandled issue for the config's missing registry URL. */
function missingRegistryUrl(): Issue<string, string> {
	return issue<string, string>({
		value: CONFIG_PATH,
		code: NO_REGISTRY_URL,
		message: `\`${CONFIG_PATH}\` names no registry URL.`,
		hint: `Set \`registryUrl\` to push somewhere other than ${DEFAULT_REGISTRY}.`,
	});
}

/** A registry client whose first pushes fail, and the pushes it saw. */
interface FlakyRegistry {
	/** Pushes the image, rejecting while the registry is still flaking */
	readonly push: (request: PushRequest) => Promise<ImageRef>;
	/** Each push, in order: `fail <target>` or `push <target>` */
	readonly pushes: readonly string[];
}

/**
 * A registry at `url` that rejects its first `flakes` pushes with
 * {@linkcode REGISTRY_UNAVAILABLE}, then serves every push after them.
 */
function flakyRegistry({
	url,
	flakes,
}: {
	readonly url: string;
	readonly flakes: number;
}): FlakyRegistry {
	const pushes: string[] = [];
	return {
		pushes,
		push: ({ target, image }) => {
			const flaking = pushes.length < flakes;
			pushes.push(`${flaking ? "fail" : "push"} ${target}`);
			if (flaking) return Promise.reject(REGISTRY_UNAVAILABLE);

			return Promise.resolve(`${url}/${image}`);
		},
	};
}

/**
 * A connection to each target, whose deinit logs `close <target>: <cause>`.
 *
 * @param released Where deinit records each close
 */
function targetConnections(
	released: string[],
): Resource<string, Connection, AppCause> {
	return new Resource<string, Connection, AppCause>({
		init: (target) => ({ target }),
		deinit: ({ target }, cause) => {
			released.push(`close ${target}: ${cause}`);
		},
	});
}

/**
 * The target rolled out just before `target`, if any: the deploy that
 * `target`'s deploy waits for.
 */
function previousTarget({
	rollout,
	target,
}: {
	readonly rollout: readonly string[];
	readonly target: string;
}): string[] {
	const index = rollout.indexOf(target);
	return rollout.slice(Math.max(0, index - 1), index);
}

Deno.test("a config-driven pipeline rolls out to every target through a flaky registry, then the app ends done", async () => {
	/** Pushes the registry fails before it recovers. */
	const REGISTRY_FLAKES = 2;

	/** Failures in a row that open the registry's breaker. */
	const TRIP_THRESHOLD = 2;

	/** How many more times a deploy pushes after a failed push. */
	const PUSH_RETRIES = 2;

	/** How long an open breaker waits before it lets a trial through. */
	const COOLDOWN_MS = 1_000;

	/** How long each target bakes before the next deploys: one cooldown. */
	const BAKE_MS = COOLDOWN_MS;

	/**
	 * The generation the trial closes the breaker at, its era: each transition
	 * moves it, so two failures, the probe, the trial and its success make 5.
	 */
	const CLOSED_AGAIN_AT = 5;

	// Given: an app lifetime, under a recording panic runtime
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });

	// Given: a breaker for the registry, on a fake clock
	const { clock, advance } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(TRIP_THRESHOLD),
		probes: cooldown(COOLDOWN_MS),
	});

	// Given: a connection resource for each target
	const released: string[] = [];
	const connections = targetConnections(released);

	// When: the app parses its raw JSON config
	const parsing = deployConfigSchema().parse({ input: RAW_CONFIG, panics });
	const parsed = await parsing.wait();
	const config = parsed.unwrap();
	const image = `${config.app}:${config.version}`;

	// When: the missing registry URL becomes an issue, handled with the default
	// #164 makes an issue stateless and moves attempts to @sekhmet/recovery;
	// this attempt then pairs the issue with a recovery instead.
	const noRegistry = missingRegistryUrl();
	const handled = await noRegistry.attempt(succeed(DEFAULT_REGISTRY)).wait();
	const registryUrl = config.registryUrl ?? noRegistry.unwrapResidue();

	// Given: the flaky registry, pushed to behind the breaker and retried, with
	// the mirror's cached image as the stand-in while the breaker is open
	const registry = flakyRegistry({ url: registryUrl, flakes: REGISTRY_FLAKES });
	const turnaways: Turnaway["reason"][] = [];
	const push: GuardedPush = breaker
		.guard({
			recovery: fromPromise({ repair: registry.push, panics }),
			whenOpen: ({ reason }) => {
				turnaways.push(reason);
				return FailedOpen(`${MIRROR}/${image}`);
			},
		})
		.retry({ times: PUSH_RETRIES });
	// {}

	// Given: a rollout over the config's stages × regions, one target each
	const targets = matrix({ stage: config.stages, region: config.regions });
	const rollout = targets.map(({ stage, region }) => `${stage}-${region}`);

	// Given: jobs that build and test the image
	const startedConnections: unknown[] = [];
	const adoptions: Adoption[] = [];
	const { job, family } = defineJobs(() => ({}));
	const build = job({ name: "build", run: () => image });
	const test = job({
		name: "test",
		plan: (p) => ({ image: p.needs(build) }),
		run: () => {},
	});

	// Given: one deploy per target, each after the previous target's, that
	// opens a connection the app adopts, pushes the image, then bakes
	const deployTo: (target: string) => Job<Deployment, unknown> = family({
		key: (target: string) => target,
		define: (target) => {
			return job({
				name: `deploy ${target}`,
				plan: (p) => ({
					image: p.needs(build),
					tested: p.needs(test),
					after: previousTarget({ rollout, target }).map((previous) => {
						return p.needs(deployTo(previous));
					}),
				}),
				run: async (_r, { image }) => {
					const started = await connections
						.start({ input: target, panics })
						.wait();
					// {}
					startedConnections.push(started);
					const connection = started.unwrap();
					adoptions.push(app.adopt({ child: connection }));

					// A failed push throws here, ending the job Failed; #189 makes a
					// body's throw a panic, so a body will return its failure instead.
					const pushed = await push.run({ target, image }).wait();
					const ref = pushed.unwrap();

					// The bake stands in for real waiting: the fake clock moves instead.
					advance(BAKE_MS);
					return connection
						.with((open) => ({ target: open.target, ref }))
						.expect("an adopted connection should be open until the app ends");
					// {}
				},
			});
		},
	});

	// Given: a report that runs last, whatever the deploys did
	const report = job({
		name: "report",
		plan: (p) => ({
			deploys: rollout.map((target) => ({
				target,
				end: p.needs(deployTo(target)),
			})),
		}),
		runIf: always(),
		run: (_r, { deploys }) => {
			return deploys.map(({ target, end }) => {
				return end
					.succeeded()
					.map(({ ref }) => `${target}: ${ref}`)
					.unwrapOr(`${target}: not deployed`);
				// {}
			});
		},
	});

	// When: the pipeline runs on the app's ending, then the app ends done
	// #189 lets runJobs take app.ending, a typed DispatchSignal, directly;
	// until then the app bridges it to an AbortSignal.
	const ran = await runJobs({
		jobs: { report },
		signal: app.ending.toAbortSignal(),
	});
	const { all: ends } = ran.unwrap();
	const ended = await app.end(DONE).wait();
	const finalState = breaker.state();

	// Then: the config parsed, without a registry URL
	assertEquals(
		config,
		DEPLOY_CONFIG,
		"the raw JSON config should parse, leaving the registry URL out",
	);

	// Then: the missing registry URL was handled with the default
	assertEquals(
		handled,
		Handled(DEFAULT_REGISTRY),
		"the missing registry URL should be handled with the default registry",
	);

	assertEquals(
		registryUrl,
		DEFAULT_REGISTRY,
		"the pipeline should push to the default registry",
	);

	// Then: every job ended Succeeded, in rollout order, the report last
	const canaryEu: Deployment = {
		target: "canary-eu",
		ref: `${MIRROR}/${image}`,
	};
	const fromRegistry = (target: string): Deployment => {
		return { target, ref: `${DEFAULT_REGISTRY}/${image}` };
	};

	assertEquals(
		ends,
		new Map<string, JobEnd<unknown>>([
			["build", Succeeded(image)],
			["test", Succeeded(undefined)],
			["deploy canary-eu", Succeeded(canaryEu)],
			["deploy canary-us", Succeeded(fromRegistry("canary-us"))],
			["deploy prod-eu", Succeeded(fromRegistry("prod-eu"))],
			["deploy prod-us", Succeeded(fromRegistry("prod-us"))],
			[
				"report",
				Succeeded([
					`canary-eu: ${MIRROR}/${image}`,
					`canary-us: ${DEFAULT_REGISTRY}/${image}`,
					`prod-eu: ${DEFAULT_REGISTRY}/${image}`,
					`prod-us: ${DEFAULT_REGISTRY}/${image}`,
				]),
			],
		]),
		"every job should succeed in rollout order, the first target from the mirror",
	);

	// Then: the flakes tripped the breaker, so the first target got the
	// mirror's image, and after its bake the trial closed the breaker again
	assertEquals(
		registry.pushes,
		[
			"fail canary-eu",
			"fail canary-eu",
			"push canary-us",
			"push prod-eu",
			"push prod-us",
		],
		"the first target's flaking pushes should trip the breaker, and the rest go through",
	);

	assertEquals(
		turnaways,
		["cooling down"],
		"only the retry after the trip should be turned away, and answered from the mirror",
	);

	assertEquals(
		finalState,
		Closed({ failures: 0, era: CLOSED_AGAIN_AT }),
		"the breaker should end closed, with no failures counted since the trial",
	);

	// Then: the app adopted every connection, and released them last opened
	// first, with its cause
	assertEquals(
		adoptions,
		rollout.map(() => Adopted()),
		"the app should adopt each target's connection",
	);

	assertEquals(
		released,
		[
			`close prod-us: ${DONE}`,
			`close prod-eu: ${DONE}`,
			`close canary-us: ${DONE}`,
			`close canary-eu: ${DONE}`,
		],
		"the app should release the connections in reverse rollout order, with its cause",
	);

	assertEquals(ended, Ok(DONE), "the app's teardown should succeed, done");

	// Then: every value handed back is a main one
	assertInstanceOf(parsing, Vow, "a parse should hand back a main vow");

	assertInstanceOf(parsed, Outcome, "a parse should settle a main outcome");

	assertInstanceOf(handled, Attempt, "an attempt should settle a main attempt");

	assertInstanceOf(push, Recovery, "a guard should hand back a main recovery");

	for (const started of startedConnections) {
		assertInstanceOf(
			started,
			Outcome,
			"starting a connection should settle a main outcome",
		);
	}

	assertInstanceOf(ran, Result, "a run should hand back a main result");

	for (const [name, end] of ends) {
		assertInstanceOf(end, JobEnd, `${name} should end with a main job end`);
	}

	assertInstanceOf(ended, Result, "an app's end should report a main result");

	assertInstanceOf(
		finalState,
		BreakerState,
		"a breaker should hand back a main state",
	);

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});
