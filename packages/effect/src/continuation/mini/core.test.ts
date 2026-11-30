/**
 * How the `Continuation` constructors build each kind of continuation: one constructor
 * per variant, each holding its payload, and none running the work it wraps.
 */

import { Enum, match, union, unionKinds } from "@sekhmet/enum/core/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import {
	Async,
	type AsyncContinuation,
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
