/**
 * `zipWith` is `zip`, then `map` over the pair, in mini and in main: two
 * effects run on their own fibers, and a function combines their values. It
 * ends as `zip` does when a side fails, panics or is cancelled, releases what
 * `zip` releases, and takes the steps of the two operators written out.
 * Exercises `@sekhmet/effect`'s effect, concurrency, effect error,
 * continuation, fiber, runtime and scheduler.
 */

import { zipWith } from "@sekhmet/effect/concurrency";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure, Success } from "@sekhmet/effect/effect";
import * as mini from "@sekhmet/effect/effect/mini";
import { Failed } from "@sekhmet/effect/effect-error";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import {
	batched,
	microtask,
	type ScheduleFn,
	Scheduler,
	sync,
} from "@sekhmet/effect/scheduler";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { matrix } from "@sekhmet/matrix";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** What the lookups fail with. */
type LookupError = "offline" | "denied";

/** A lookup of a user, or of how many posts they have. */
type Lookup<T> = Effect<void, T, LookupError>;

/** Two lookups, and what combines what they find. */
interface Sides {
	readonly user: Lookup<string>;
	readonly posts: Lookup<number>;
	readonly combine: (pair: [user: string, posts: number]) => string;
}

/** A lookup the test ends by hand, and whether it was released before that. */
interface ManualLookup<T> {
	readonly effect: Lookup<T>;
	readonly end: (result: mini.EffectResult<T, LookupError>) => void;
	readonly isReleased: () => boolean;
}

/** What the user lookup finds. */
const USER = "Ada";

/** What the posts lookup finds. */
const POSTS = 2;

/** Turns a test may run before it is sure a fiber won't end. */
const MAX_TURNS = 100;

/** The same lookups combined by each form of `zipWith`, and written out. */
const FORMS: Record<
	"method" | "function" | "mini" | "zip, then map",
	(sides: Sides) => Lookup<string>
> = {
	method: ({ user, posts, combine }) => {
		return user.zipWith({ other: posts, combine });
	},
	function: ({ user, posts, combine }) => {
		return zipWith(user, { other: posts, combine });
	},
	mini: ({ user, posts, combine }) => {
		return Effect.fromMini(mini.zipWith(user, { other: posts, combine }));
	},
	"zip, then map": ({ user, posts, combine }) => {
		return user.zip(posts).map(combine);
	},
};

/** The names of {@linkcode FORMS}. */
const FORM_NAMES = [
	"method",
	"function",
	"mini",
	"zip, then map",
] satisfies (keyof typeof FORMS)[];

/** Combines a user and their posts, in that order. */
function summarize([user, posts]: [user: string, posts: number]): string {
	return `${user} has ${posts} posts`;
}

/** A lookup that waits until it is ended or released. */
function manualLookup<T>(): ManualLookup<T> {
	let end: ManualLookup<T>["end"] | undefined;
	let released = false;

	return {
		effect: new Effect(() => {
			return Async((resolve) => {
				end = (result) => resolve(Ready(result));

				return () => {
					released = true;
				};
			});
		}),
		end: (result) => end?.(result),
		isReleased: () => released,
	};
}

/** A lookup that throws `bug`. */
function throwing<T>(bug: Error): Lookup<T> {
	return new Effect(() => {
		throw bug;
	});
}

/** A function that counts its calls, and combines nothing. */
function countedCombine(): { combine: () => string; calls: () => number } {
	let calls = 0;

	return {
		combine: () => {
			calls++;
			return "";
		},
		calls: () => calls,
	};
}

/** Forks `effect` on `schedule`, collecting its results. */
function start<T, E>({
	effect,
	schedule,
}: {
	effect: Effect<void, T, E>;
	schedule: ScheduleFn;
}): {
	fiber: Fiber<void, T, E>;
	results: Result<T, fiberError.FiberError<E>>[];
} {
	const runtime = new Runtime<void>({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule }) },
	});
	const results: Result<T, fiberError.FiberError<E>>[] = [];
	const fiber = fork(runtime, effect);
	fiber.join((result) => void results.push(result));

	return { fiber, results };
}

/** Forks `effect` on a scheduler cranked by hand, one fiber step a turn. */
function startCranked<T, E>(
	effect: Effect<void, T, E>,
): {
	fiber: Fiber<void, T, E>;
	runTurns: (atMost: number) => number;
} {
	const turns: (() => void)[] = [];
	const runtime = new Runtime<void>({
		input: undefined,
		config: {
			scheduler: new Scheduler({
				schedule: (runTurn) => void turns.push(runTurn),
				stepBudget: 1,
			}),
			fiberConfig: { stepBudget: 1 },
		},
	});

	return {
		fiber: fork(runtime, effect),
		runTurns: (atMost) => {
			let ran = 0;
			while (ran < atMost) {
				const runTurn = turns.shift();
				if (runTurn === undefined) break;
				runTurn();
				ran++;
			}

			return ran;
		},
	};
}

/** The turns, of one fiber step each, that `effect` and its sides take. */
function stepsToEnd<T, E>(effect: Effect<void, T, E>): number {
	const { fiber, runTurns } = startCranked(effect);
	let ended = false;
	fiber.join(() => {
		ended = true;
	});
	for (let steps = 1; steps <= MAX_TURNS; steps++) {
		runTurns(1);
		if (ended) return steps;
	}
	throw new Error(`the fiber should end within ${MAX_TURNS} steps`);
}

/**
 * How many sides still run, in all, when `pair` of two waiting lookups is
 * cancelled after each of its turns, one run for each.
 */
function leftRunning({
	pair,
	lastTurn,
}: {
	pair: (sides: Sides) => Effect<void, unknown, LookupError>;
	lastTurn: number;
}): number {
	let running = 0;
	const side = <T>(): Lookup<T> => {
		return new Effect(() => {
			return Async(() => {
				running++;

				return () => {
					running--;
				};
			});
		});
	};
	for (let turn = 0; turn <= lastTurn; turn++) {
		const { fiber, runTurns } = startCranked(
			pair({ user: side(), posts: side(), combine: summarize }),
		);
		runTurns(turn);
		fiber.cancel();
		runTurns(MAX_TURNS);
	}

	return running;
}

/** Lets a yielding schedule run the turns it deferred. */
async function settle(): Promise<void> {
	for (let flush = 0; flush < 2; flush++) {
		await new Promise<void>((resolve) => setTimeout(resolve, 0));
	}
}

Deno.test("zipWith combines both values in argument order, on a yielding schedule", async (t) => {
	const schedules = { microtask, batched };

	for (const { form, schedule, first } of matrix({
		form: FORM_NAMES,
		schedule: ["microtask", "batched"] satisfies (keyof typeof schedules)[],
		first: ["user", "posts"] satisfies ("user" | "posts")[],
	})) {
		await t.step(`${form}, on ${schedule}, ${first} first`, async () => {
			// Given: two lookups, combined
			const user = manualLookup<string>();
			const posts = manualLookup<number>();
			const { results } = start({
				effect: FORMS[form]({
					user: user.effect,
					posts: posts.effect,
					combine: summarize,
				}),
				schedule: schedules[schedule](),
			});
			await settle();
			const ends = {
				user: () => user.end(Ok(USER)),
				posts: () => posts.end(Ok(POSTS)),
			};

			// When: one finishes, then the other
			ends[first]();
			await settle();
			const afterFirst = [...results];
			ends[first === "user" ? "posts" : "user"]();
			await settle();

			// Then: they are combined in argument order, once both have
			assertEquals(afterFirst, [], "zipWith should wait for both lookups");

			assertEquals(
				results,
				[Ok(summarize([USER, POSTS]))],
				"zipWith should combine the values in argument order",
			);
		});
	}
});

Deno.test("zipWith fails with the first failure, and releases the other side", async (t) => {
	for (const form of FORM_NAMES) {
		await t.step(form, () => {
			// Given: two waiting lookups, combined
			/** What the side that fails first fails with. */
			const FIRST: LookupError = "offline";

			/** What the other side would fail with. */
			const SECOND: LookupError = "denied";

			const { combine, calls } = countedCombine();
			const user = manualLookup<string>();
			const posts = manualLookup<number>();
			const { results } = start({
				effect: FORMS[form]({
					user: user.effect,
					posts: posts.effect,
					combine,
				}),
				schedule: sync(),
			});

			// When: the right one fails, then the left one
			posts.end(Err(Failed(FIRST)));
			user.end(Err(Failed(SECOND)));

			// Then: the first failure is the result, and the left was released
			assertEquals(
				results,
				[Err(fiberError.Failed(FIRST))],
				"zipWith should fail with the first failure",
			);

			assertEquals(
				user.isReleased(),
				true,
				"zipWith should release the side that hadn't ended",
			);

			assertEquals(calls(), 0, "nothing should be combined on a failure");
		});
	}
});

Deno.test("zipWith panics when one side does, and releases the other", async (t) => {
	for (const { form, side } of matrix({
		form: FORM_NAMES,
		side: ["user", "posts"] satisfies ("user" | "posts")[],
	})) {
		await t.step(`${form}, when ${side} throws`, () => {
			// Given: a lookup that throws, and one that waits
			/** What the throwing side throws. */
			const BUG = new Error("bug");

			const { combine, calls } = countedCombine();
			const user = manualLookup<string>();
			const posts = manualLookup<number>();
			const waiting = side === "user" ? posts : user;

			// When: they are combined
			const { results } = start({
				effect: FORMS[form]({
					user: side === "user" ? throwing(BUG) : user.effect,
					posts: side === "posts" ? throwing(BUG) : posts.effect,
					combine,
				}),
				schedule: sync(),
			});

			// Then: the throw is the panic, and the waiting side was stopped
			assertEquals(
				results,
				[Err(fiberError.Panicked<LookupError>(BUG))],
				"zipWith should panic with what its side threw",
			);

			// The right side is cancelled before it starts when the left throws.
			assertEquals(
				waiting.isReleased(),
				side === "posts",
				"zipWith should release the other side, if it had started",
			);

			assertEquals(calls(), 0, "nothing should be combined on a panic");
		});
	}
});

Deno.test("zipWith panics when its function throws, which orElse doesn't see", async (t) => {
	for (const form of FORM_NAMES) {
		await t.step(form, () => {
			// Given: a function that throws
			/** What combining the values throws. */
			const BUG = new Error("can't combine");

			const seen: unknown[] = [];
			const combined = FORMS[form]({
				user: Success(USER),
				posts: Success(POSTS),
				combine: () => {
					throw BUG;
				},
			});

			// When: two lookups are combined with it, under a recovery
			const { results } = start({
				effect: combined
					.orElse(() => Success(USER))
					.inspectException((exception) => seen.push(exception)),
				schedule: sync(),
			});

			// Then: it is an exception, as a throw in any combinator is
			assertEquals(
				results,
				[Err(fiberError.Panicked<never>(BUG))],
				"a throw in combine should panic the fiber",
			);

			assertEquals(seen, [BUG], "inspectException should see the throw");
		});
	}
});

Deno.test("cancelling a zipWith releases both sides and combines nothing", async (t) => {
	for (const form of FORM_NAMES) {
		await t.step(form, () => {
			// Given: a zipWith of two waiting lookups
			const { combine, calls } = countedCombine();
			const user = manualLookup<string>();
			const posts = manualLookup<number>();
			const { fiber, results } = start({
				effect: FORMS[form]({
					user: user.effect,
					posts: posts.effect,
					combine,
				}),
				schedule: sync(),
			});

			// When: it is cancelled
			fiber.cancel();

			// Then: it ends as cancelled, and both sides were released
			assertEquals(
				results,
				[Err(fiberError.Cancelled<LookupError>())],
				"a cancelled zipWith should end as cancelled",
			);

			assertEquals(
				[user.isReleased(), posts.isReleased()],
				[true, true],
				"cancelling a zipWith should release both its sides",
			);

			assertEquals(calls(), 0, "nothing should be combined on a cancel");
		});
	}
});

Deno.test("zipWith takes the steps of zip, then map", async (t) => {
	/** The steps an operator adds to a fiber: its first step, and its next. */
	const OPERATOR_STEPS = 2;

	const endings: Record<string, () => Lookup<number>> = {
		succeeds: () => Success(POSTS),
		fails: () => Failure("offline"),
		throws: () => throwing(new Error("bug")),
	};

	for (const [ending, posts] of Object.entries(endings)) {
		await t.step(`when a side ${ending}`, () => {
			// Given: two lookups, the second of which ends so
			const user: Lookup<string> = Success(USER);

			// When: zip and each form run, one step a turn
			const zipSteps = stepsToEnd(user.zip(posts()));
			const steps = FORM_NAMES.map((form) => {
				return stepsToEnd(
					FORMS[form]({ user, posts: posts(), combine: summarize }),
				);
			});

			// Then: each takes zip's steps, and one operator's
			assertEquals(
				steps,
				FORM_NAMES.map(() => zipSteps + OPERATOR_STEPS),
				"each form should take the steps of zip and of one operator",
			);
		});
	}
});

Deno.test("a zipWith cancelled early leaves no more running than zip does", () => {
	// Given: a zip of two lookups that wait, cancelled after each of its turns
	/** Turns enough for any form to fork its sides and wait for them. */
	const LAST_TURN = 15;

	const withZip = leftRunning({
		pair: ({ user, posts }) => user.zip(posts),
		lastTurn: LAST_TURN,
	});

	// When: each form is cancelled so
	const withForms = FORM_NAMES.map((form) => {
		return leftRunning({ pair: FORMS[form], lastTurn: LAST_TURN });
	});

	// Then: it leaves running what zip does: today, some (#218)
	assertEquals(
		withForms,
		FORM_NAMES.map(() => withZip),
		"zipWith should leave exactly as many sides running as zip",
	);
});

Deno.test("zipWith infers the combined value, and refuses what zip refuses", () => {
	/** What one effect reads from the runtime. */
	interface Config {
		/** The user to look up */
		readonly user: string;
	}

	// Given: an effect that reads a config, and one that reads nothing
	const user = new Effect<Config, string, never>((config) => {
		return Ready(miniResult.Ok(config.user));
	});
	const posts = Success(POSTS);

	// When: they are combined, with no annotation
	const byMethod = user.zipWith({
		other: posts,
		combine: ([name, count]) => ({ name, count }),
	});
	const byFunction = zipWith(user, {
		other: posts,
		combine: ([name, count]) => ({ name, count }),
	});
	const inMini = mini.zipWith(user, {
		other: posts,
		combine: ([name, count]) => ({ name, count }),
	});

	// Then: each needs the config and succeeds with the combined value
	assertType<
		IsExact<
			typeof byMethod,
			Effect<Config, { name: string; count: number }, never>
		>
	>(true);

	assertType<IsExact<typeof byFunction, typeof byMethod>>(true);

	assertType<
		IsExact<
			typeof inMini,
			mini.Effect<Config, { name: string; count: number }, never>
		>
	>(true);

	// When: main's is given an error or an input zip refuses, or a wrong combine
	const combine = () => "";
	const takesString = ([, right]: [string, string]) => right;
	const takesTwo = (name: string, count: number) => name + count;

	// Then: it doesn't compile
	// @ts-expect-error a string error isn't never
	user.zipWith({ other: Failure("offline"), combine });

	// @ts-expect-error the left side, which reads nothing, decides the input
	posts.zipWith({ other: user, combine });

	// @ts-expect-error combine is given a number on the right
	user.zipWith({ other: posts, combine: takesString });

	// @ts-expect-error combine takes the pair, not two values
	user.zipWith({ other: posts, combine: takesTwo });

	assertEquals(
		[byMethod, byFunction, inMini].map((effect) => effect instanceof Effect),
		[true, true, false],
		"main's zipWith should hand out a main Effect, and mini's a mini one",
	);
});
