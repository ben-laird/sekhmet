/**
 * How the `Continuation` constructors build each kind of continuation: one constructor
 * per variant, each holding its payload, and none running the work it wraps.
 */

import { Enum, match, union, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import {
	Async,
	type AsyncContinuation,
	Chained,
	type ChainedSteps,
	Continuation,
	Deferred,
	type DeferredContinuation,
	Ready,
} from "./core.ts";

Deno.test("each constructor builds its variant of Continuation", () => {
	/** The computation's value. */
	const VALUE: number = 42;

	/** Starts async work that never resolves, with no cleanup. */
	const START: AsyncContinuation<number> = () => undefined;

	/** Takes the next step, to a ready value. */
	const NEXT: DeferredContinuation<number> = () => Ready(1);

	// Given: one continuation of each kind
	const values: Continuation<number>[] = [
		Ready(VALUE),
		Async(START),
		Deferred(NEXT),
	];

	// When: each is read as an enum
	const read = values.map((value) => {
		return [unionKinds(value), union(value)];
	});

	// Then: each is a Continuation and an Enum, with its kind and payload
	for (const value of values) {
		assertInstanceOf(
			value,
			Continuation,
			"each constructor should build a Continuation",
		);

		assertInstanceOf(value, Enum, "a Continuation should be an Enum");
	}

	assertEquals(
		read,
		[
			["Ready", VALUE],
			["Async", START],
			["Deferred", NEXT],
		],
		"each constructor should build its own kind, holding its payload",
	);
});

Deno.test("Async() wraps a callback-driven computation without running it", () => {
	// Given: an async computation that records when it starts
	let started = false;
	const fn: AsyncContinuation<number> = () => {
		started = true;
	};

	// When: wrapping it with Async()
	const subject = Async(fn);

	// Then: it is an Async continuation holding the function, not yet started
	assertEquals(
		unionKinds(subject),
		"Async",
		"Async() should build the Async variant",
	);

	assertStrictEquals(
		union(subject),
		fn,
		"an Async continuation should hold the very computation it wraps",
	);

	assertEquals(
		started,
		false,
		"wrapping a computation in Async() should not start it",
	);
});

Deno.test("Deferred() wraps a lazy step without running it", () => {
	// Given: a deferred step that records when it runs
	let ran = false;
	const fn = () => {
		ran = true;
		return Ready(1);
	};

	// When: wrapping it with Deferred()
	const subject = Deferred(fn);

	// Then: it is a Deferred continuation holding the function, not yet run
	assertEquals(
		unionKinds(subject),
		"Deferred",
		"Deferred() should build the Deferred variant",
	);

	assertStrictEquals(
		union(subject),
		fn,
		"a Deferred continuation should hold the very step it wraps",
	);

	assertEquals(ran, false, "wrapping a step in Deferred() should not run it");
});

Deno.test("Chained() holds its two steps without running either", () => {
	// Given: two steps that record what runs
	const ran: string[] = [];
	const steps: ChainedSteps<number, never, string> = {
		firstStep: () => {
			ran.push("firstStep");
			return Ready(Ok(1));
		},
		nextStep: () => {
			ran.push("nextStep");
			return Ready("continued");
		},
	};

	// When: chaining them with Chained()
	const subject = Chained(steps);

	// Then: it is a Chained continuation that opens to the steps, neither of them run
	assertEquals(
		unionKinds(subject),
		"Chained",
		"Chained() should build the Chained variant",
	);

	const opened = match(subject)<unknown>({
		Ready: () => undefined,
		Async: () => undefined,
		Deferred: () => undefined,
		Chained: (open) => open<unknown>((held) => held),
	});

	assertStrictEquals(
		opened,
		steps,
		"a Chained continuation should open to the very steps it holds",
	);

	assertEquals(ran, [], "chaining steps with Chained() should run nothing");
});

Deno.test("ChainedSteps hold a first step of exactly the type the next one reads", () => {
	// Given: steps of each type, wider and narrower
	type Wide = number | string;
	const build = <S, F, T>(): ChainedSteps<S, F, T>[] => [];

	// When: steps of one type are used as steps of another

	// Then: neither the success nor the error type widens or narrows, and the
	// continuation's value only widens
	// @ts-expect-error: a next step that reads numbers can't be given a string
	const narrowedSuccess: ChainedSteps<number, never, 0>[] = build<
		Wide,
		never,
		0
	>();
	// @ts-expect-error: a first step that yields a number may yield a string too
	const widenedSuccess: ChainedSteps<Wide, never, 0>[] = build<
		number,
		never,
		0
	>();
	// @ts-expect-error: a next step that reads numbers can't be given a string
	const narrowedError: ChainedSteps<0, number, 0>[] = build<0, Wide, 0>();
	// @ts-expect-error: a first step that fails with a number may fail with a string too
	const widenedError: ChainedSteps<0, Wide, 0>[] = build<0, number, 0>();
	// @ts-expect-error: the continuation may hold a string
	const narrowedValue: ChainedSteps<0, 0, number>[] = build<0, 0, Wide>();
	const widenedValue: ChainedSteps<0, 0, Wide>[] = build<0, 0, number>();

	assertEquals(
		[
			narrowedSuccess,
			widenedSuccess,
			narrowedError,
			widenedError,
			narrowedValue,
			widenedValue,
		].flat(),
		[],
		"the steps should only be compared as types",
	);
});

Deno.test("Continuations nest: a Deferred step can yield another continuation", () => {
	// Given: a Deferred that produces an Async that produces a Ready
	/** The value at the bottom of the nested continuations. */
	const INNERMOST = 7;

	const nested = Deferred(() => {
		return Async<number>((resolve) => resolve(Ready(INNERMOST)));
	});

	// When: driving it to completion by hand
	let resolved: Continuation<number> | undefined;
	const drive = (c: Continuation<number>): void => {
		match(c)({
			Ready: () => {
				resolved = c;
			},
			Deferred: (fn) => drive(fn()),
			Async: (fn) => {
				fn(drive);
			},
			Chained: () => {
				throw new Error("Expected no Chained");
			},
		});
	};
	drive(nested);

	// Then: the innermost value is reached
	assertEquals(
		resolved,
		Ready(INNERMOST),
		"driving nested continuations should reach the innermost Ready",
	);
});
