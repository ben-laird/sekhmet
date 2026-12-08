/**
 * The main `FiberState`: a mini fiber state with its predicates, accessors
 * and unwraps as methods, which hand out a complete fiber's result as a main
 * `Result` of a main `FiberError`, and `fromMini` to view a mini one as main.
 */

import type * as miniEnum from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Async, Ready } from "@/src/continuation/main/mod.ts";
import { Effect, Success } from "@/src/effect/main/mod.ts";
import * as miniFiber from "@/src/fiber/mini/mod.ts";
import {
	Cancelled,
	Failed,
	type FiberError,
} from "@/src/fiber-error/main/mod.ts";
import * as miniFiberError from "@/src/fiber-error/mini/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";
import * as mini from "../mini/mod.ts";
import {
	Complete,
	FiberState,
	Queued,
	type QueuedFiberState,
	Running,
	type RunningFiberState,
} from "./mod.ts";

Deno.test("main FiberState is a mini one, and fromMini views a mini one", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	// Given: a mini fiber state and a main one
	const miniValue = mini.Queued(QUEUED_STATE);
	const main = Queued(QUEUED_STATE);

	// When: each is viewed as main
	const view = FiberState.fromMini(miniValue);
	const viewOfMain = FiberState.fromMini(main);

	// Then: both are main and mini, and a main value views as itself
	assertInstanceOf(
		view,
		FiberState,
		"fromMini should view a mini fiber state as a main one",
	);

	assertInstanceOf(
		main,
		mini.FiberState,
		"a main fiber state should also be a mini one",
	);

	assertEquals(
		view,
		main,
		"the main view should equal the main fiber state of the same kind",
	);

	assertStrictEquals(
		viewOfMain,
		main,
		"fromMini should return a main fiber state unchanged",
	);
});

Deno.test("main FiberState methods test and read the fiber state", () => {
	/** A queued fiber's record: the effect it will run, and no joiners. */
	const QUEUED_STATE: QueuedFiberState<void, number, string> = {
		effect: Success(1),
		finalizers: [],
	};

	/** A running fiber's record: its current step, and no joiners. */
	const RUNNING_STATE: RunningFiberState<number, string> = {
		currentOutput: Ready(Ok(1)),
		finalizers: [],
	};

	// Given: a main Queued fiber state and another kind
	const held = Queued(QUEUED_STATE);
	const other = Running(RUNNING_STATE);

	// When: they are tested and read with their methods
	const areQueued = [held.isQueued(), other.isQueued()];
	const areRunning = [held.isRunning(), other.isRunning()];
	const record = held.queued();
	const unwrapped = held.unwrapQueued();

	// Then: each holds for its own kind, and the payload reads as main
	assertEquals(
		areQueued,
		[true, false],
		"isQueued() should hold for a Queued fiber state only",
	);

	assertEquals(
		areRunning,
		[false, true],
		"isRunning() should hold for a Running fiber state only",
	);

	assertEquals(
		record,
		Some(QUEUED_STATE),
		"queued() should give a main Option of the queued fiber's record",
	);

	assertEquals(
		unwrapped,
		QUEUED_STATE,
		"unwrapQueued() should give the queued fiber's record",
	);
});

/** One way a fiber completes: the result it holds, and the main one read. */
interface End {
	readonly name: string;
	readonly held: miniResult.Result<number, miniFiberError.FiberError<string>>;
	readonly read: Result<number, FiberError<string>>;
}

/** A fiber that completes with `value`, and one that fails with `error`. */
function ends({ value, error }: { value: number; error: string }): End[] {
	return [
		{ name: "a success", held: miniResult.Ok(value), read: Ok(value) },
		{
			name: "a failure",
			held: miniResult.Err(miniFiberError.Failed(error)),
			read: Err(Failed(error)),
		},
	];
}

/** The state of a fiber that hasn't started, so it has no result. */
function queuedState(): FiberState<void, number, string> {
	return Queued({ effect: Success(0), finalizers: [] });
}

/** A fiber waiting until it is cancelled. */
function waitingFiber(): miniFiber.Fiber<void, number, string> {
	return miniFiber.fork(
		new Runtime<void>({
			input: undefined,
			config: { scheduler: new Scheduler({ schedule: sync() }) },
		}),
		new Effect<void, number, string>(() => Async(() => () => {})),
	);
}

Deno.test("main FiberState reads a complete fiber's result as main values", async (t) => {
	/** What the fiber succeeded with. */
	const VALUE = 42;

	/** What the fiber failed with. */
	const OFFLINE = "offline";

	for (const { name, held, read } of ends({ value: VALUE, error: OFFLINE })) {
		await t.step(name, () => {
			// Given: a main state holding the mini result a fiber completed with
			const state: FiberState<void, number, string> = Complete(held);

			// Given: a fallback that records when it is computed
			const computed: FiberState<void, number, string>[] = [];
			const fallback = (other: FiberState<void, number, string>) => {
				computed.push(other);
				return miniResult.Ok(0);
			};

			// When: the result is tested
			const seen: Result<number, FiberError<string>>[] = [];
			const isSeen = state.isCompleteAnd((result) => {
				seen.push(result);
				return true;
			});
			const isRefused = state.isCompleteAnd(() => false);

			// Then: the predicate saw main values once, and its answer counts
			assertEquals(
				[isSeen, isRefused],
				[true, false],
				"isCompleteAnd() should return its predicate's answer",
			);

			assertEquals(
				seen,
				[read],
				"isCompleteAnd() should hand its predicate the main result, once",
			);

			// When: the result is read each way
			const option = state.complete();
			const reads = {
				expectComplete: state.expectComplete("the fiber should be complete"),
				unwrapComplete: state.unwrapComplete(),
				unwrapCompleteOr: state.unwrapCompleteOr(miniResult.Ok(0)),
				unwrapCompleteOrElse: state.unwrapCompleteOrElse(fallback),
			};

			// Then: each hands out a main Result of a main FiberError
			assertEquals(
				option,
				Some(read),
				"complete() should give a main Option of the main result",
			);

			for (const [method, result] of Object.entries(reads)) {
				assertEquals(result, read, `${method}() should give the main result`);
			}

			assertEquals(
				computed,
				[],
				"a complete state should not compute the fallback",
			);
		});
	}
});

Deno.test("main FiberState hands out a mini fallback as main values", async (t) => {
	/** What the fiber succeeded with. */
	const VALUE = 42;

	/** What the fiber failed with. */
	const OFFLINE = "offline";

	for (const { name, held, read } of ends({ value: VALUE, error: OFFLINE })) {
		await t.step(name, () => {
			// Given: a state with no result, and a mini fallback
			const state = queuedState();

			// When: its result is read, with the fallback and without
			const fallback = state.unwrapCompleteOr(held);
			const others: unknown[] = [];
			const computed = state.unwrapCompleteOrElse((other) => {
				others.push(other);
				return held;
			});
			const none = state.complete();

			// Then: the fallback is handed out as main, and there is no result
			assertEquals(
				fallback,
				read,
				"unwrapCompleteOr() should give a mini fallback as main",
			);

			assertEquals(
				computed,
				read,
				"unwrapCompleteOrElse() should give a mini fallback as main",
			);

			assertEquals(
				others.map((other) => other === state),
				[true],
				"the fallback should be computed once, from the state",
			);

			assertEquals(
				none,
				None<Result<number, FiberError<string>>>(),
				"a state that isn't Complete should have no result",
			);
		});
	}
});

Deno.test("isCompleteAnd doesn't run its predicate on a state with no result", () => {
	// Given: a state with no result
	const state = queuedState();

	// When: its result is tested
	const seen: unknown[] = [];
	const isSeen = state.isCompleteAnd((result) => {
		seen.push(result);
		return true;
	});

	// Then: the answer is false, and the predicate saw nothing
	assertEquals(isSeen, false, "a Queued state should not be Complete");

	assertEquals(seen, [], "the predicate should have no result to see");
});

Deno.test("a main view of a live state reads main values once the fiber completes", () => {
	// Given: a main view of a suspended fiber's state
	const fiber = waitingFiber();
	const view = FiberState.fromMini(getStructParams(fiber).fiberState);
	const hadNoResult = view.complete().isNone();

	// When: the fiber completes, which switches the state in place
	miniFiber.cancel(fiber);

	// Then: the view reads the main result, and mini's functions the mini one
	assert(hadNoResult, "a suspended fiber should have no result");

	assertEquals(
		view.unwrapComplete(),
		Err(Cancelled<string>()),
		"the view should read the main result",
	);

	assertEquals(
		mini.unwrapComplete(view),
		miniResult.Err(miniFiberError.Cancelled<string>()),
		"mini's functions should still read the mini result the state holds",
	);
});

Deno.test("main FiberState leaves the user's own values and errors as they are", () => {
	/** What the panicked fiber threw. */
	const BUG = new Error("bug");

	// Given: a value and an error that are the user's own mini enums
	const value = miniResult.Ok(0);
	const error = miniFiberError.Failed("");

	// When: results holding them are read
	const succeeded = Complete(miniResult.Ok(value)).unwrapComplete();
	const failed = Complete(
		miniResult.Err(miniFiberError.Failed(error)),
	).unwrapComplete();

	const panicked = Complete(
		miniResult.Err(miniFiberError.Panicked(BUG)),
	).unwrapComplete();

	// Then: only the Result and FiberError around them were converted
	assertStrictEquals(
		succeeded.unwrap(),
		value,
		"the value should be the user's own",
	);

	assertStrictEquals(
		failed.unwrapErr().unwrapFailed(),
		error,
		"the typed error should be the user's own",
	);

	assertStrictEquals(
		panicked.unwrapErr().unwrapPanicked(),
		BUG,
		"the exception should be what the fiber threw",
	);
});

Deno.test("main FiberState's types name main values, and keep mini's narrowing", () => {
	/** What the state's methods should hand out. */
	type Ended = Result<number, FiberError<string>>;

	/** What a Complete state narrows to. */
	type Narrowed = miniEnum.Enum<
		miniEnum.Isolate<mini.FiberStateVariants<void, number, string>, "Complete">
	> &
		FiberState<void, number, string>;

	// Given: a complete state
	const state: FiberState<void, number, string> = Complete(miniResult.Ok(0));

	// When / Then: every reader names the main classes, and fallbacks stay mini
	assertType<IsExact<ReturnType<typeof state.complete>, Option<Ended>>>(true);

	assertType<IsExact<ReturnType<typeof state.expectComplete>, Ended>>(true);

	assertType<IsExact<ReturnType<typeof state.unwrapComplete>, Ended>>(true);

	assertType<IsExact<ReturnType<typeof state.unwrapCompleteOr>, Ended>>(true);

	assertType<IsExact<ReturnType<typeof state.unwrapCompleteOrElse>, Ended>>(
		true,
	);

	assertType<
		IsExact<
			Parameters<typeof state.unwrapCompleteOr>[0],
			miniResult.Result<number, miniFiberError.FiberError<string>>
		>
	>(true);

	// Then: isCompleteAnd narrows an open state
	if (state.isCompleteAnd((ended) => ended.isErr())) {
		assertType<IsExact<typeof state, Narrowed>>(true);
	}

	// Then: on a narrowed state it answers a boolean, so its false branch
	// doesn't collapse to never
	if (state.isComplete()) {
		const isOk: boolean = state.isCompleteAnd((ended) => {
			assertType<IsExact<typeof ended, Ended>>(true);

			return ended.isOk();
		});

		assert(isOk, "isCompleteAnd() should test a narrowed state's result");
	}

	// Then: its value and error neither widen nor narrow, as in mini
	// @ts-expect-error the value type doesn't widen
	const widerValue: FiberState<void, number | string, string> = state;

	// @ts-expect-error the value type doesn't narrow
	const narrowerValue: FiberState<void, 0, string> = state;

	// @ts-expect-error the error type doesn't widen
	const widerError: FiberState<void, number, string | number> = state;

	// @ts-expect-error the error type doesn't narrow
	const narrowerError: FiberState<void, number, "offline"> = state;

	for (const same of [widerValue, narrowerValue, widerError, narrowerError]) {
		assertStrictEquals(
			same,
			state,
			"the assignments are type tests; each should be the same state",
		);
	}
});
