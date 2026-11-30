import * as miniEnum from "@sekhmet/enum/core/mini";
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
	Ready,
} from "@/src/continuation/continuation.ts";

Deno.test("Ready() wraps an immediately available value", () => {
	// Given: a value
	const value = { done: true };

	// When: wrapping it with Ready()
	const subject = Ready(value);

	// Then: it is a Ready continuation carrying the value
	assertInstanceOf(
		subject,
		Continuation,
		"Ready() should build a Continuation",
	);

	assertEquals(
		miniEnum.unionKinds(subject),
		"Ready",
		"Ready() should build the Ready variant",
	);

	assertStrictEquals(
		miniEnum.union(subject),
		value,
		"a Ready continuation should carry the very value it wraps",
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
		miniEnum.unionKinds(subject),
		"Async",
		"Async() should build the Async variant",
	);

	assertStrictEquals(
		miniEnum.union(subject),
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
		miniEnum.unionKinds(subject),
		"Deferred",
		"Deferred() should build the Deferred variant",
	);

	assertStrictEquals(
		miniEnum.union(subject),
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
		miniEnum.match(c)({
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
