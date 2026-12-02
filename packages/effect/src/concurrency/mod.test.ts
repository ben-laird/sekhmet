/**
 * The concurrency entrypoint's `zip`, `zipWith` and `joinEffect`: they take
 * main or mini effects and fibers and hand out main values, as the root does,
 * while the deep path and mini's barrels hold the mini functions.
 */

import * as root from "@sekhmet/effect";
import * as deep from "@sekhmet/effect/concurrency/concurrency";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { getStructParams, struct } from "@sekhmet/primordials/struct";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Effect, Failure, Success } from "@/src/effect/main/mod.ts";
import * as miniEffect from "@/src/effect/mini/mod.ts";
import { type Fiber, fork } from "@/src/fiber/main/mod.ts";
import * as miniFiber from "@/src/fiber/mini/mod.ts";
import { Failed, type FiberError } from "@/src/fiber-error/main/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";
import { joinEffect, zip, zipWith } from "./mod.ts";

/** A runtime on the sync schedule, so each fiber runs as soon as it can. */
function syncRuntime(): Runtime<void> {
	return new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
}

/** The results an effect's fiber hands a joiner: one, as it runs at once. */
function run<T, E>(
	effect: miniEffect.Effect<void, T, E>,
): Result<T, FiberError<E>>[] {
	const results: Result<T, FiberError<E>>[] = [];
	fork(syncRuntime(), effect).join((result) => void results.push(result));

	return results;
}

Deno.test("zip hands out a main Effect from main and mini effects", async (t) => {
	/** What the left effect succeeds with. */
	const LEFT = "Ada";

	/** What the right effect succeeds with. */
	const RIGHT = 42;

	const forms = {
		"main effects": () => zip(Success(LEFT), Success(RIGHT)),
		"mini effects": () => {
			return zip(miniEffect.Success(LEFT), miniEffect.Success(RIGHT));
		},
	};

	for (const [name, zipped] of Object.entries(forms)) {
		await t.step(name, () => {
			// Given: two effects of that form

			// When: they are zipped, and a main method chains on the result
			const chained = zipped().map(([left, right]) => `${left} ${right}`);

			// Then: the chain is a main Effect that sees both values
			assertEquals(
				chained instanceof Effect,
				true,
				"zip should hand out a main Effect",
			);

			assertEquals(
				run(chained),
				[Ok(`${LEFT} ${RIGHT}`)],
				"the chain should see both values, in order",
			);
		});
	}
});

Deno.test("zipWith hands out a main Effect from main and mini effects", async (t) => {
	/** What the left effect succeeds with. */
	const LEFT = "Ada";

	/** What the right effect succeeds with. */
	const RIGHT = 42;

	const combine = ([left, right]: [string, number]) => `${left} ${right}`;
	const forms = {
		"main effects": () => {
			return zipWith(Success(LEFT), { other: Success(RIGHT), combine });
		},
		"mini effects": () => {
			return zipWith(miniEffect.Success(LEFT), {
				other: miniEffect.Success(RIGHT),
				combine,
			});
		},
	};

	for (const [name, combined] of Object.entries(forms)) {
		await t.step(name, () => {
			// Given: two effects of that form

			// When: they are combined, and a main method chains on the result
			const chained = combined().map((value) => value.length);

			// Then: the chain is a main Effect that sees the combined value
			assertEquals(
				chained instanceof Effect,
				true,
				"zipWith should hand out a main Effect",
			);

			assertEquals(
				run(chained),
				[Ok(combine([LEFT, RIGHT]).length)],
				"the chain should see the combined value",
			);
		});
	}
});

Deno.test("joinEffect hands out a main Effect that fails with a main FiberError", async (t) => {
	/** What the joined fiber fails with. */
	const OFFLINE = "offline";

	const fibers = {
		"a main fiber": () => fork(syncRuntime(), Failure(OFFLINE)),
		"a mini fiber": () => miniFiber.fork(syncRuntime(), Failure(OFFLINE)),
	};

	for (const [name, failedFiber] of Object.entries(fibers)) {
		await t.step(name, () => {
			// Given: a fiber of that form, which has failed
			const fiber = failedFiber();

			// When: it is joined as an effect, and a main method chains on it
			const seen: FiberError<string>[] = [];
			const joined = joinEffect(fiber).inspectError((error) => {
				seen.push(error);
			});
			const results = run(joined);

			// Then: the chain sees a main FiberError, and fails with it
			assertEquals(
				joined instanceof Effect,
				true,
				"joinEffect should hand out a main Effect",
			);

			assertEquals(
				seen,
				[Failed(OFFLINE)],
				"joinEffect's error should be a main FiberError",
			);

			assertEquals(
				results,
				[Err(Failed(Failed(OFFLINE)))],
				"the waiting fiber should fail with that error as its own",
			);
		});
	}
});

Deno.test("joinEffect reads nothing of its fiber until it runs, as mini's", async (t) => {
	const forms = {
		mini: miniFiber.joinEffect<void, number, never>,
		main: joinEffect<void, number, never>,
	};

	for (const [name, joined] of Object.entries(forms)) {
		await t.step(name, () => {
			// Given: a mini fiber that counts the reads of its params
			const fiber = miniFiber.fork(syncRuntime(), Success(0));
			const params = getStructParams(fiber);
			let reads = 0;
			Object.defineProperty(fiber, struct, {
				get: () => {
					reads++;
					return params;
				},
			});

			// When: it is joined as an effect, which then runs
			const waiting = joined(fiber);
			const readsBeforeRun = reads;
			const results = run(waiting);

			// Then: only running the effect read the fiber
			assertEquals(readsBeforeRun, 0, "building it should read nothing");

			assertEquals(reads > 0, true, "running it should read the fiber");

			assertEquals(results, [Ok(0)], "it should succeed with its value");
		});
	}
});

Deno.test("the root exports the main zip, zipWith and joinEffect, and mini the mini ones", () => {
	// Given: the root, the deep path and mini's barrels

	// When / Then: the root's are the entrypoint's
	assertStrictEquals(root.zip, zip, "the root's zip should be main");

	assertStrictEquals(
		root.zipWith,
		zipWith,
		"the root's zipWith should be main",
	);

	assertStrictEquals(
		root.joinEffect,
		joinEffect,
		"the root's joinEffect should be main",
	);

	// Then: the deep path holds the functions of mini's barrels
	assertStrictEquals(
		deep.zip,
		miniEffect.zip,
		"the deep path's zip should be mini's",
	);

	assertStrictEquals(
		deep.zipWith,
		miniEffect.zipWith,
		"the deep path's zipWith should be mini's",
	);

	assertStrictEquals(
		deep.joinEffect,
		miniFiber.joinEffect,
		"the deep path's joinEffect should be mini's",
	);

	assertEquals(
		deep.zip(Success(0), Success(1)) instanceof Effect,
		false,
		"mini's zip should hand out a mini Effect",
	);
});

Deno.test("zip's and joinEffect's types name main values and take mini ones", () => {
	/** The typed failures an effect may end with: a union. */
	type LookupError = "not found" | "denied";

	// Given: a main effect and fiber with a union of typed errors
	const effect: Effect<void, number, LookupError> = Success(0);
	const fiber: Fiber<void, number, LookupError> = fork(syncRuntime(), effect);

	// Given: the same, typed as mini
	const asMiniEffect: miniEffect.Effect<void, number, LookupError> = effect;
	const asMiniFiber: miniFiber.Fiber<void, number, LookupError> = fiber;

	// When: each form is zipped and joined
	const zipped = zip(effect, Success("a"));
	const zippedMini = zip(asMiniEffect, asMiniEffect);
	const joined = joinEffect(fiber);
	const joinedMini = joinEffect(asMiniFiber);

	// Then: the results name the main classes
	assertType<
		IsExact<
			typeof zipped,
			Effect<void, [left: number, right: string], LookupError>
		>
	>(true);

	assertType<
		IsExact<
			typeof zippedMini,
			Effect<void, [left: number, right: number], LookupError>
		>
	>(true);

	assertType<
		IsExact<typeof joined, Effect<unknown, number, FiberError<LookupError>>>
	>(true);

	assertType<IsExact<typeof joinedMini, typeof joined>>(true);

	// Then: two effects whose errors differ are still a mismatch
	// @ts-expect-error a number error doesn't fit a string one
	zip(Failure("a"), Failure(1));

	assertEquals(
		[zipped, zippedMini, joined, joinedMini].map((value) => {
			return value instanceof Effect;
		}),
		[true, true, true, true],
		"each should be the main Effect its type says",
	);
});
