import { Err, Ok } from "@sekhmet/enum/result/mini";
import { assertEquals } from "@std/assert";
import {
	Async,
	type Continuation,
	Deferred,
	Ready,
} from "@/src/continuation/mini/core.ts";
import {
	Effect,
	type EffectResult,
	Failure,
	Success,
} from "@/src/effect/mini/effect.ts";
import * as TestSubject from "@/src/effect/mini/operations.ts";
import { ExceptionOccurred, Failed } from "@/src/effect-error/mini/core.ts";
import { fork } from "@/src/execution/execution.ts";
import { join } from "@/src/fiber/mini/fiber.ts";
import * as fiberError from "@/src/fiber-error/mini/core.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

// --- harness ---

/** Runs an input-free effect on a synchronous runtime. */
function run<T, E>(effect: Effect<void, T, E>): fiberError.FiberResult<T, E> {
	return runWith(effect, undefined);
}

/** Runs an effect with an input on a synchronous runtime and returns its settled result. */
function runWith<I, T, E>(
	effect: Effect<I, T, E>,
	input: I,
): fiberError.FiberResult<T, E> {
	const runtime = new Runtime({
		input,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let outcome: fiberError.FiberResult<T, E> | undefined;
	join(fork(runtime, effect), (result) => {
		outcome = result;
	});
	if (outcome === undefined) {
		throw new Error("Expected the fiber to complete synchronously");
	}
	return outcome;
}

/** Runs an effect whose source settles later, returning a probe for its result. */
function runLater<T, E>(
	effect: Effect<void, T, E>,
): () => fiberError.FiberResult<T, E> | undefined {
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let outcome: fiberError.FiberResult<T, E> | undefined;
	join(fork(runtime, effect), (result) => {
		outcome = result;
	});
	return () => outcome;
}

/** An Async source effect settled by the test after forking. */
function deferredSource<T, E>(): {
	effect: Effect<void, T, E>;
	settle: (result: EffectResult<T, E>) => void;
} {
	let resolver: ((c: Continuation<EffectResult<T, E>>) => void) | undefined;
	return {
		effect: new Effect(() => {
			return Async((resolve) => {
				resolver = resolve;
			});
		}),
		settle: (result) => resolver?.(Ready(result)),
	};
}

/** A source effect that settles with an untyped exception. */
function excepting<T, E>(exception: unknown): Effect<void, T, E> {
	return new Effect(() => Ready(Err(ExceptionOccurred(exception))));
}

const succeed = <T>(value: T): Effect<void, T, string> => Success(value);
const fail = <T = number>(error: string): Effect<void, T, string> => {
	return Failure(error);
};

/**
 * The exception the {@linkcode SOURCES} fixture settles with, shared so its
 * identity can be checked wherever an operation passes it through.
 */
const BOOM = new Error("boom");

/** The three ways a source can settle, for law and table tests. */
const SOURCES: [string, Effect<void, number, string>][] = [
	["Success(0)", succeed(0)],
	["Success(7)", succeed(7)],
	["Success(-3)", succeed(-3)],
	["Failure", fail("bad")],
	["exception", excepting(BOOM)],
];

// --- map ---

Deno.test("map() transforms the success value", () => {
	// Given: a successful effect
	/** What the effect succeeds with; the mapping doubles it. */
	const VALUE = 5;

	// When: mapping it
	const result = run(TestSubject.map(succeed(VALUE), (n) => n * 2));

	// Then: the mapped value
	assertEquals(
		result,
		Ok(VALUE * 2),
		"map() should transform the success value",
	);
});

Deno.test("map() passes failures and exceptions through untouched", async (t) => {
	await t.step("Failure", () => {
		// Given: a failing effect and a tracking mapping
		/** The effect's typed error. */
		const ERROR = "bad";

		let called = false;

		// When: mapping it
		const result = run(
			TestSubject.map(fail(ERROR), (n) => {
				called = true;
				return n;
			}),
		);

		// Then: the failure is preserved and the mapping never ran
		assertEquals(
			result,
			Err(fiberError.Failed(ERROR)),
			"map() should pass a typed failure through unchanged",
		);

		assertEquals(called, false, "map() should not run on a failure");
	});

	await t.step("exception", () => {
		// Given: an effect that settles with an exception

		// When: mapping it
		const result = run(
			TestSubject.map(excepting<number, string>(BOOM), (n) => n),
		);

		// Then: the exception surfaces as a panic
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"map() should pass an exception through, surfacing as a panic",
		);
	});
});

Deno.test("map() captures a throwing mapping as a panic", () => {
	// Given: a successful effect and a throwing mapping

	// When: mapping it
	const result = run(
		TestSubject.map(succeed(1), () => {
			throw BOOM;
		}),
	);

	// Then: the fiber panics with the thrown value
	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"a throwing mapping should make the fiber panic with the thrown value",
	);
});

Deno.test("map() waits for an async source", () => {
	// Given: a mapped effect over a source that settles later
	/** What the source settles with; the mapping adds one. */
	const VALUE = 41;

	const source = deferredSource<number, string>();
	const probe = runLater(TestSubject.map(source.effect, (n) => n + 1));
	const before = probe();

	// When: the source settles
	source.settle(Ok(VALUE));

	// Then: the mapped value arrives only then
	assertEquals(
		before,
		undefined,
		"a mapped effect should wait while its source is pending",
	);

	assertEquals(
		probe(),
		Ok(VALUE + 1),
		"the mapped value should arrive once the source settles",
	);
});

Deno.test("map() obeys the functor laws", async (t) => {
	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	for (const [label, effect] of SOURCES) {
		await t.step(`identity on ${label}`, () => {
			// Given: an effect

			// When: mapping with identity
			const mapped = run(TestSubject.map(effect, (x) => x));

			// Then: the result equals the unmapped effect's
			assertEquals(
				mapped,
				run(effect),
				"mapping with identity should leave the outcome unchanged",
			);
		});

		await t.step(`composition on ${label}`, () => {
			// Given: an effect

			// When: mapping in two steps versus once
			const twoSteps = run(TestSubject.map(TestSubject.map(effect, f), g));
			const oneStep = run(TestSubject.map(effect, (x) => g(f(x))));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				"mapping f then g should equal mapping their composition",
			);
		});
	}
});

// --- mapOr ---

Deno.test("mapOr() maps success or substitutes the default on failure", async (t) => {
	await t.step("Success", () => {
		// Given: a successful effect
		/** What the effect succeeds with; the mapping squares it. */
		const VALUE = 3;

		// When: mapping with a default
		const result = run(TestSubject.mapOr(succeed(VALUE), 0, (n) => n * n));

		// Then: the mapped value
		assertEquals(
			result,
			Ok(VALUE * VALUE),
			"mapOr() should map a success value",
		);
	});

	await t.step("Failure", () => {
		// Given: a failing effect
		/** The default mapOr() substitutes for a failure. */
		const DEFAULT = -1;

		// When: mapping with a default
		const result = run(TestSubject.mapOr(fail("bad"), DEFAULT, (n) => n));

		// Then: the default, as a success
		assertEquals(
			result,
			Ok(DEFAULT),
			"mapOr() should succeed with the default on a typed failure",
		);
	});

	await t.step("exception is not replaced by the default", () => {
		// Given: an effect that settles with an exception

		// When: mapping with a default
		const result = run(
			TestSubject.mapOr(excepting<number, string>(BOOM), -1, (n) => n),
		);

		// Then: the exception still surfaces as a panic
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"mapOr() should not replace an exception with the default",
		);
	});

	await t.step("throwing mapping", () => {
		// Given: a successful effect and a throwing mapping

		// When: mapping with a default
		const result = run(
			TestSubject.mapOr(succeed(1), 0, () => {
				throw BOOM;
			}),
		);

		// Then: the fiber panics
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"a throwing mapping should make the fiber panic",
		);
	});
});

// --- mapOrElse ---

Deno.test("mapOrElse() folds both arms into a success", async (t) => {
	const arms = {
		Ok: (n: number) => `ok:${n}`,
		Err: (e: string) => `err:${e}`,
	};

	await t.step("Success", () => {
		// Given: a successful effect
		/** What the effect succeeds with. */
		const VALUE = 4;

		// When: folding
		const result = run(TestSubject.mapOrElse(succeed(VALUE), arms));

		// Then: the Ok arm's output
		assertEquals(
			result,
			Ok(`ok:${VALUE}`),
			"mapOrElse() should fold a success through the Ok arm",
		);
	});

	await t.step("Failure", () => {
		// Given: a failing effect
		/** The effect's typed error. */
		const ERROR = "bad";

		// When: folding
		const result = run(TestSubject.mapOrElse(fail(ERROR), arms));

		// Then: the Err arm's output, as a success
		assertEquals(
			result,
			Ok(`err:${ERROR}`),
			"mapOrElse() should fold a typed failure through the Err arm into a success",
		);
	});

	await t.step("exception bypasses both arms", () => {
		// Given: an effect that settles with an exception

		// When: folding
		const result = run(
			TestSubject.mapOrElse(excepting<number, string>(BOOM), arms),
		);

		// Then: the exception still surfaces as a panic
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"mapOrElse() should let an exception bypass both arms",
		);
	});

	await t.step("throwing arm", () => {
		// Given: a failing effect and a throwing Err arm

		// When: folding
		const result = run(
			TestSubject.mapOrElse(fail("bad"), {
				Ok: (n) => n,
				Err: () => {
					throw BOOM;
				},
			}),
		);

		// Then: the fiber panics
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"a throwing arm should make the fiber panic",
		);
	});
});

// --- mapError ---

Deno.test("mapError() transforms only the typed error", async (t) => {
	await t.step("Failure", () => {
		// Given: a failing effect
		/** The effect's typed error; the mapping takes its length. */
		const ERROR = "abc";

		// When: mapping the error
		const result = run(TestSubject.mapError(fail(ERROR), (e) => e.length));

		// Then: the mapped error
		assertEquals(
			result,
			Err(fiberError.Failed(ERROR.length)),
			"mapError() should transform the typed error",
		);
	});

	await t.step("Success", () => {
		// Given: a successful effect
		/** What the effect succeeds with. */
		const VALUE = 1;

		// When: mapping the error
		const result = run(TestSubject.mapError(succeed(VALUE), (e) => e.length));

		// Then: the success is preserved
		assertEquals(
			result,
			Ok(VALUE),
			"mapError() should pass a success through unchanged",
		);
	});

	await t.step("exception", () => {
		// Given: an effect settling with an exception, and a tracking mapping
		let called = false;

		// When: mapping the error
		const result = run(
			TestSubject.mapError(excepting<number, string>(BOOM), (e) => {
				called = true;
				return e;
			}),
		);

		// Then: the exception passes through without the mapping
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"mapError() should pass an exception through, surfacing as a panic",
		);

		assertEquals(called, false, "mapError() should not run on an exception");
	});

	await t.step("throwing mapping", () => {
		// Given: a failing effect and a throwing mapping

		// When: mapping the error
		const result = run(
			TestSubject.mapError(fail("bad"), () => {
				throw BOOM;
			}),
		);

		// Then: the fiber panics
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"a throwing error mapping should make the fiber panic",
		);
	});
});

Deno.test("mapError() obeys the functor laws on the error channel", async (t) => {
	const f = (e: string) => e.length;
	const g = (n: number) => n * 10;

	for (const [label, effect] of SOURCES) {
		await t.step(`identity on ${label}`, () => {
			// Given: an effect

			// When: mapping the error with identity
			const mapped = run(TestSubject.mapError(effect, (e) => e));

			// Then: the result equals the unmapped effect's
			assertEquals(
				mapped,
				run(effect),
				"mapping the error with identity should leave the outcome unchanged",
			);
		});

		await t.step(`composition on ${label}`, () => {
			// Given: an effect

			// When: mapping the error in two steps versus once
			const twoSteps = run(
				TestSubject.mapError(TestSubject.mapError(effect, f), g),
			);
			const oneStep = run(TestSubject.mapError(effect, (e) => g(f(e))));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				"mapping the error by f then g should equal mapping by their composition",
			);
		});
	}
});

// --- inspect / inspectError / inspectException ---

Deno.test("inspect family observes exactly its own channel and preserves the result", async (t) => {
	for (const [label, effect] of SOURCES) {
		await t.step(label, () => {
			// Given: an effect and recorders for each channel
			const seen: string[] = [];

			// When: inspecting all three channels
			const inspected = TestSubject.inspectException(
				TestSubject.inspectError(
					TestSubject.inspect(effect, (v) => seen.push(`value:${v}`)),
					(e) => seen.push(`error:${e}`),
				),
				(x) => seen.push(`exception:${x === BOOM}`),
			);
			const result = run(inspected);

			// Then: the result is unchanged and exactly one channel was observed
			assertEquals(
				result,
				run(effect),
				"inspecting should leave the outcome unchanged",
			);

			assertEquals(
				seen.length,
				1,
				"exactly one inspector, the one for the outcome's channel, should run",
			);
		});
	}
});

Deno.test("inspect() sees the success value", () => {
	// Given: a successful effect and a recorder
	/** What the effect succeeds with. */
	const VALUE = 5;

	const seen: number[] = [];

	// When: inspecting it
	const result = run(TestSubject.inspect(succeed(VALUE), (n) => seen.push(n)));

	// Then: the value was observed and preserved
	assertEquals(seen, [VALUE], "inspect() should see the success value once");

	assertEquals(result, Ok(VALUE), "inspect() should keep the success value");
});

Deno.test("inspectError() sees the typed error", () => {
	// Given: a failing effect and a recorder
	/** The effect's typed error. */
	const ERROR = "bad";

	const seen: string[] = [];

	// When: inspecting the error
	const result = run(
		TestSubject.inspectError(fail(ERROR), (e) => seen.push(e)),
	);

	// Then: the error was observed and preserved
	assertEquals(seen, [ERROR], "inspectError() should see the typed error once");

	assertEquals(
		result,
		Err(fiberError.Failed(ERROR)),
		"inspectError() should keep the typed failure",
	);
});

Deno.test("inspectException() sees the thrown exception", () => {
	// Given: an effect settling with an exception, and a recorder
	const seen: unknown[] = [];

	// When: inspecting the exception
	const result = run(
		TestSubject.inspectException(excepting<number, string>(BOOM), (x) => {
			return seen.push(x);
		}),
	);

	// Then: the exception was observed and preserved
	assertEquals(
		seen,
		[BOOM],
		"inspectException() should see the exception once",
	);

	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"inspectException() should keep the exception, surfacing as a panic",
	);
});

Deno.test("an exception thrown by the wrapped effect reaches the operation", async (t) => {
	const throwBoom = (): never => {
		throw BOOM;
	};
	const throwingSources: [string, Effect<void, number, string>][] = [
		["on invocation", new Effect(throwBoom)],
		["in a Deferred step", new Effect(() => Deferred(throwBoom))],
		["while setting up an Async step", new Effect(() => Async(throwBoom))],
	];

	for (const [label, source] of throwingSources) {
		await t.step(label, () => {
			// Given: a source that throws, wrapped directly by inspectException
			const seen: unknown[] = [];

			// When: running it
			const result = run(
				TestSubject.inspectException(source, (x) => seen.push(x)),
			);

			// Then: the operation observed the exception like a settled one
			assertEquals(
				seen,
				[BOOM],
				"the wrapping operation should observe a throw from its source",
			);

			assertEquals(
				result,
				Err(fiberError.Panicked(BOOM)),
				"a throw from the source should surface as a panic",
			);
		});
	}
});

Deno.test("an Async setup that resolves and then throws panics, wrapped or not", async (t) => {
	// A throw after resolving is a bug in the effect, so it panics consistently.
	const resolveThenThrow = new Effect<void, number, string>(() => {
		return Async((resolve) => {
			resolve(Ready(Ok(5)));
			throw BOOM;
		});
	});

	await t.step("bare effect", () => {
		// Given: the effect on its own

		// When: running it
		const result = run(resolveThenThrow);

		// Then: the fiber panics with the thrown value
		assertEquals(
			result,
			Err(fiberError.Panicked(BOOM)),
			"a setup that throws after resolving should make the fiber panic",
		);
	});

	await t.step("identity law: map(e, x => x) ≡ e", () => {
		// Given: the effect, wrapped once and twice in identity maps

		// When: running each
		const once = run(TestSubject.map(resolveThenThrow, (x) => x));
		const twice = run(
			TestSubject.map(
				TestSubject.map(resolveThenThrow, (x) => x),
				(x) => x,
			),
		);

		// Then: both match the bare effect
		assertEquals(
			once,
			run(resolveThenThrow),
			"one identity map should not change the panic",
		);

		assertEquals(
			twice,
			run(resolveThenThrow),
			"two identity maps should not change the panic",
		);
	});
});

Deno.test("a throwing inspector turns the result into a panic", async (t) => {
	const other = new Error("inspector failed");
	const throwOther = () => {
		throw other;
	};

	await t.step("inspect", () => {
		// Given: a successful effect with a throwing inspector

		// When: running it
		const result = run(TestSubject.inspect(succeed(1), throwOther));

		// Then: the inspector's exception wins
		assertEquals(
			result,
			Err(fiberError.Panicked(other)),
			"a throwing inspect() should turn a success into the inspector's panic",
		);
	});

	await t.step("inspectError", () => {
		// Given: a failing effect with a throwing inspector

		// When: running it
		const result = run(TestSubject.inspectError(fail("bad"), throwOther));

		// Then: the inspector's exception wins
		assertEquals(
			result,
			Err(fiberError.Panicked(other)),
			"a throwing inspectError() should turn a failure into the inspector's panic",
		);
	});

	await t.step("inspectException", () => {
		// Given: an exception-settling effect with a throwing inspector

		// When: running it
		const result = run(
			TestSubject.inspectException(excepting<number, string>(BOOM), throwOther),
		);

		// Then: the inspector's exception replaces the original
		assertEquals(
			result,
			Err(fiberError.Panicked(other)),
			"a throwing inspectException() should replace the original exception",
		);
	});
});

// --- and ---

Deno.test("and() feeds the first success into the second effect", () => {
	// Given: an effect and a next step that reads its input
	/** What the first effect succeeds with; the next step doubles it. */
	const VALUE = 21;

	const double = new Effect<number, number, string>((n) => Ready(Ok(n * 2)));

	// When: sequencing them
	const result = run(TestSubject.and(succeed(VALUE), double));

	// Then: the next step received the first value
	assertEquals(
		result,
		Ok(VALUE * 2),
		"and() should run the next step with the first value as its input",
	);
});

Deno.test("and() short-circuits on failure and exception", async (t) => {
	for (const [label, first, expected] of [
		["Failure", fail("bad"), Err(fiberError.Failed("bad"))],
		[
			"exception",
			excepting<number, string>(BOOM),
			Err(fiberError.Panicked<string>(BOOM)),
		],
	] as const) {
		await t.step(label, () => {
			// Given: a non-successful first effect and a tracked next step
			let called = false;
			const next = new Effect<number, number, string>((n) => {
				called = true;
				return Ready(Ok(n));
			});

			// When: sequencing them
			const result = run(TestSubject.and(first, next));

			// Then: the first outcome passes through and next never runs
			assertEquals(
				result,
				expected,
				"and() should pass the first effect's non-success through",
			);

			assertEquals(
				called,
				false,
				"and() should not run the next step after a non-success",
			);
		});
	}
});

Deno.test("and() propagates the second effect's failure", () => {
	// Given: a success followed by a failing step
	const next = new Effect<number, number, string>(() => {
		return Ready(Err(ExceptionOccurred(BOOM)));
	});

	// When: sequencing them
	const result = run(TestSubject.and(succeed(1), next));

	// Then: the second outcome is the result
	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"and() should settle with the next step's outcome",
	);
});

Deno.test("and() captures a throwing next step as a panic", () => {
	// Given: a next step that throws when invoked
	const next = new Effect<number, number, string>(() => {
		throw BOOM;
	});

	// When: sequencing
	const result = run(TestSubject.and(succeed(1), next));

	// Then: the fiber panics
	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"a throwing next step should make the fiber panic",
	);
});

// --- andThen ---

Deno.test("andThen() chains a computed effect sharing the original input", () => {
	// Given: an effect reading its input, and a continuation also reading it
	/** The input both steps receive. */
	const INPUT = "in";

	const readInput = new Effect<string, string, never>((input) => {
		return Ready(Ok(input));
	});
	const chained = TestSubject.andThen(readInput, (first) => {
		return new Effect<string, string, never>((input) => {
			return Ready(Ok(`${first}+${input}`));
		});
	});

	// When: running with an input
	const result = runWith(chained, INPUT);

	// Then: both steps saw the same input
	assertEquals(
		result,
		Ok(`${INPUT}+${INPUT}`),
		"andThen() should give the computed effect the original input",
	);
});

Deno.test("andThen() short-circuits on failure and exception", async (t) => {
	for (const [label, first, expected] of [
		["Failure", fail("bad"), Err(fiberError.Failed("bad"))],
		[
			"exception",
			excepting<number, string>(BOOM),
			Err(fiberError.Panicked<string>(BOOM)),
		],
	] as const) {
		await t.step(label, () => {
			// Given: a non-successful first effect and a tracked continuation
			let called = false;

			// When: chaining
			const result = run(
				TestSubject.andThen(first, (n) => {
					called = true;
					return succeed(n);
				}),
			);

			// Then: the first outcome passes through and the continuation never runs
			assertEquals(
				result,
				expected,
				"andThen() should pass the first effect's non-success through",
			);

			assertEquals(
				called,
				false,
				"andThen() should not run the continuation after a non-success",
			);
		});
	}
});

Deno.test("andThen() captures a throwing continuation as a panic", () => {
	// Given: a continuation that throws instead of returning an effect

	// When: chaining
	const result = run(
		TestSubject.andThen(succeed(1), (): Effect<void, number, string> => {
			throw BOOM;
		}),
	);

	// Then: the fiber panics
	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"a throwing continuation should make the fiber panic",
	);
});

Deno.test("andThen() waits for an async first step", () => {
	// Given: a chain over a source that settles later
	/** What the source settles with; the continuation triples it. */
	const VALUE = 3;

	const source = deferredSource<number, string>();
	const probe = runLater(
		TestSubject.andThen(source.effect, (n) => succeed(n * 3)),
	);
	const before = probe();

	// When: the source settles
	source.settle(Ok(VALUE));

	// Then: the chained value arrives only then
	assertEquals(
		before,
		undefined,
		"a chained effect should wait while its first step is pending",
	);

	assertEquals(
		probe(),
		Ok(VALUE * 3),
		"the chained value should arrive once the first step settles",
	);
});

Deno.test("andThen() obeys the monad laws (Success as unit)", async (t) => {
	const f = (n: number): Effect<void, number, string> => {
		return n >= 0 ? succeed(n * 2) : fail("negative");
	};
	const g = (n: number): Effect<void, number, string> => {
		return n < 10 ? succeed(n + 1) : fail("too big");
	};

	await t.step("left identity: andThen(Success(a), f) ≡ f(a)", () => {
		for (const a of [0, 1, -1, 7, 100]) {
			// Given: a plain value a

			// When: lifting then chaining f
			const result = run(TestSubject.andThen(succeed(a), f));

			// Then: it equals running f(a)
			assertEquals(
				result,
				run(f(a)),
				"chaining f onto Success(a) should equal running f(a)",
			);
		}
	});

	for (const [label, m] of SOURCES) {
		await t.step(`right identity on ${label}: andThen(m, Success) ≡ m`, () => {
			// Given: an effect m

			// When: chaining with Success
			const result = run(TestSubject.andThen(m, succeed));

			// Then: it equals m
			assertEquals(
				result,
				run(m),
				"chaining Success onto m should leave its outcome unchanged",
			);
		});

		await t.step(`associativity on ${label}`, () => {
			// Given: an effect m and continuations f, g

			// When: associating left versus right
			const left = run(TestSubject.andThen(TestSubject.andThen(m, f), g));
			const right = run(
				TestSubject.andThen(m, (x) => TestSubject.andThen(f(x), g)),
			);

			// Then: both agree
			assertEquals(
				left,
				right,
				"chaining f then g should equal chaining their composition",
			);
		});
	}
});

// --- or ---

Deno.test("or() feeds the typed error into the fallback effect", () => {
	// Given: a failing effect and a fallback that reads the error
	/** The effect's typed error; the fallback succeeds with its length. */
	const ERROR = "abcd";

	const recover = new Effect<string, number, string>((e) => {
		return Ready(Ok(e.length));
	});

	// When: combining them
	const result = run(TestSubject.or(fail(ERROR), recover));

	// Then: the fallback received the error
	assertEquals(
		result,
		Ok(ERROR.length),
		"or() should run the fallback with the typed error as its input",
	);
});

Deno.test("or() does not run the fallback on success or exception", async (t) => {
	for (const [label, first, expected] of [
		["Success", succeed(1), Ok(1)],
		[
			"exception",
			excepting<number, string>(BOOM),
			Err(fiberError.Panicked<string>(BOOM)),
		],
	] as const) {
		await t.step(label, () => {
			// Given: a non-failing first effect and a tracked fallback
			let called = false;
			const fallback = new Effect<string, number, string>(() => {
				called = true;
				return Ready(Ok(0));
			});

			// When: combining them
			const result = run(TestSubject.or(first, fallback));

			// Then: the first outcome stands and the fallback never runs
			assertEquals(
				result,
				expected,
				"or() should keep the first effect's outcome when it is not a typed failure",
			);

			assertEquals(
				called,
				false,
				"or() should not run the fallback unless the first effect fails",
			);
		});
	}
});

Deno.test("or() propagates the fallback's own failure", () => {
	// Given: a failing effect and a failing fallback
	/** The first effect's typed error, which the fallback raises. */
	const ERROR = "first";

	const fallback = new Effect<string, number, number>((e) => {
		return Ready(Err(ExceptionOccurred(e)));
	});

	// When: combining them
	const result = run(TestSubject.or(fail(ERROR), fallback));

	// Then: the fallback's outcome is the result
	assertEquals(
		result,
		Err(fiberError.Panicked(ERROR)),
		"or() should settle with the fallback's own outcome",
	);
});

// --- orElse ---

Deno.test("orElse() recovers via a computed effect sharing the original input", () => {
	// Given: an effect failing with a typed error, and a recovery reading the input
	/** The effect's typed error. */
	const ERROR = "bad";

	/** The input both the effect and the recovery receive. */
	const INPUT = "in";

	const failing = new Effect<string, string, string>(() => {
		return Ready(Err(Failed(ERROR)));
	});
	const recover = (e: string) => {
		return new Effect<string, string, string>((input) => {
			return Ready(Ok(`${e}@${input}`));
		});
	};

	// When: running the recovered effect with an input
	const result = runWith(TestSubject.orElse(failing, recover), INPUT);

	// Then: the recovery saw both the error and the original input
	assertEquals(
		result,
		Ok(`${ERROR}@${INPUT}`),
		"orElse() should give the recovery the error and the original input",
	);
});

Deno.test("orElse() does not run the recovery on success or exception", async (t) => {
	for (const [label, first, expected] of [
		["Success", succeed(1), Ok(1)],
		[
			"exception",
			excepting<number, string>(BOOM),
			Err(fiberError.Panicked<string>(BOOM)),
		],
	] as const) {
		await t.step(label, () => {
			// Given: a non-failing first effect and a tracked recovery
			let called = false;

			// When: recovering
			const result = run(
				TestSubject.orElse(first, () => {
					called = true;
					return succeed(0);
				}),
			);

			// Then: the first outcome stands and the recovery never runs
			assertEquals(
				result,
				expected,
				"orElse() should keep the first effect's outcome when it is not a typed failure",
			);

			assertEquals(
				called,
				false,
				"orElse() should not run the recovery unless the first effect fails",
			);
		});
	}
});

Deno.test("orElse() captures a throwing recovery as a panic", () => {
	// Given: a recovery that throws instead of returning an effect

	// When: recovering a failure
	const result = run(
		TestSubject.orElse(fail("bad"), (): Effect<void, number, string> => {
			throw BOOM;
		}),
	);

	// Then: the fiber panics
	assertEquals(
		result,
		Err(fiberError.Panicked(BOOM)),
		"a throwing recovery should make the fiber panic",
	);
});

Deno.test("orElse() obeys the monad laws on the error channel (Failure as unit)", async (t) => {
	const f = (e: string): Effect<void, number, string> => {
		return e === "" ? succeed(0) : fail(`${e}!`);
	};
	const g = (e: string): Effect<void, number, string> => {
		return e.length > 4 ? succeed(e.length) : fail(e.toUpperCase());
	};

	await t.step("left identity: orElse(Failure(e), f) ≡ f(e)", () => {
		for (const e of ["", "a", "boom"]) {
			// Given: an error value e

			// When: lifting then recovering with f
			const result = run(TestSubject.orElse(fail(e), f));

			// Then: it equals running f(e)
			assertEquals(
				result,
				run(f(e)),
				"recovering Failure(e) with f should equal running f(e)",
			);
		}
	});

	for (const [label, m] of SOURCES) {
		await t.step(`right identity on ${label}: orElse(m, Failure) ≡ m`, () => {
			// Given: an effect m

			// When: recovering with Failure
			const result = run(TestSubject.orElse(m, (e) => fail(e)));

			// Then: it equals m
			assertEquals(
				result,
				run(m),
				"recovering m with Failure should leave its outcome unchanged",
			);
		});

		await t.step(`associativity on ${label}`, () => {
			// Given: an effect m and recoveries f, g

			// When: associating left versus right
			const left = run(TestSubject.orElse(TestSubject.orElse(m, f), g));
			const right = run(
				TestSubject.orElse(m, (e) => TestSubject.orElse(f(e), g)),
			);

			// Then: both agree
			assertEquals(
				left,
				right,
				"recovering by f then g should equal recovering by their composition",
			);
		});
	}
});

// --- inspectEffect ---

Deno.test("inspectEffect() runs an effect on the value, and keeps the value", () => {
	// Given: an effect on a numeric input, and an inspector that reads it too
	/** The input the effects share. */
	const INPUT = 3;

	/** What the effect succeeds with. */
	const VALUE = 5;

	const seen: number[][] = [];
	const source: Effect<number, number, string> = Success(VALUE);
	const record = (value: number) => {
		return new Effect<number, string, string>((input) => {
			seen.push([input, value]);
			return Ready(Ok("recorded"));
		});
	};

	// When: inspecting it
	const result = runWith(TestSubject.inspectEffect(source, record), INPUT);

	// Then: the inspector read the input and the value, which stays
	assertEquals(
		seen,
		[[INPUT, VALUE]],
		"the inspector should read the same input, and the value",
	);

	assertEquals(result, Ok(VALUE), "inspectEffect() should keep the value");
});

Deno.test("inspectEffect() passes failures and exceptions through, inspecting nothing", async (t) => {
	for (const [label, effect] of SOURCES.slice(-2)) {
		await t.step(label, () => {
			// Given: an effect that doesn't succeed
			let inspected = 0;

			// When: inspecting it
			const result = run(
				TestSubject.inspectEffect(effect, () => {
					inspected++;
					return succeed(0);
				}),
			);

			// Then: it ends as it would have
			assertEquals(inspected, 0, "there should be no value to inspect");

			assertEquals(result, run(effect), "the ending should be unchanged");
		});
	}
});

Deno.test("inspectEffect() ends as the inspecting effect does when that fails or throws", async (t) => {
	/** The inspector's typed error. */
	const ERROR = "log full";

	const endings: [string, () => Effect<void, number, string>, unknown][] = [
		["a typed failure", () => fail(ERROR), Err(fiberError.Failed(ERROR))],
		[
			"an exception",
			() => excepting(BOOM),
			Err(fiberError.Panicked<string>(BOOM)),
		],
		[
			"a throw as the effect is made",
			() => {
				throw BOOM;
			},
			Err(fiberError.Panicked<string>(BOOM)),
		],
	];

	for (const [label, inspector, expected] of endings) {
		await t.step(label, () => {
			// Given: an inspector that ends that way

			// When: it inspects a success
			const result: unknown = run(
				TestSubject.inspectEffect(succeed(0), inspector),
			);

			// Then: the whole does too
			assertEquals(result, expected, "the inspector's ending should win");
		});
	}
});

Deno.test("inspectEffect() waits for an async inspector", () => {
	// Given: an inspector that settles later
	const source = deferredSource<string, string>();
	const probe = runLater(
		TestSubject.inspectEffect(succeed(1), () => source.effect),
	);
	const before = probe();

	// When: it settles
	source.settle(Ok("recorded"));

	// Then: the value arrives only then
	assertEquals(before, undefined, "the value should wait for the inspector");

	assertEquals(probe(), Ok(1), "the value should arrive once it settles");
});

Deno.test("inspectEffect() with inspect's side effect is inspect()", async (t) => {
	for (const [label, effect] of SOURCES) {
		await t.step(label, () => {
			// Given: the same side effect, as a function and as an effect
			const seenSync: number[] = [];
			const seenEffect: number[] = [];

			// When: each inspects the effect
			const sync = run(
				TestSubject.inspect(effect, (value) => seenSync.push(value)),
			);
			const asEffect = run(
				TestSubject.inspectEffect(effect, (value) => {
					return new Effect(() => Ready(Ok(seenEffect.push(value))));
				}),
			);

			// Then: they see and give the same
			assertEquals(seenEffect, seenSync, "both should see the same value");

			assertEquals(asEffect, sync, "both should end the same");
		});
	}
});

// --- inspectErrorEffect ---

Deno.test("inspectErrorEffect() runs an effect on the error, and keeps the error", () => {
	// Given: a failing effect on a numeric input, and an inspector that reads it too
	/** The input the effects share. */
	const INPUT = 3;

	/** The effect's typed error. */
	const ERROR = "bad";

	const seen: unknown[][] = [];
	const source: Effect<number, number, string> = Failure(ERROR);
	const record = (error: string) => {
		return new Effect<number, string, string>((input) => {
			seen.push([input, error]);
			return Ready(Ok("recorded"));
		});
	};

	// When: inspecting it
	const result = runWith(TestSubject.inspectErrorEffect(source, record), INPUT);

	// Then: the inspector read the input and the error, which stays
	assertEquals(
		seen,
		[[INPUT, ERROR]],
		"the inspector should read the same input, and the error",
	);

	assertEquals(
		result,
		Err(fiberError.Failed(ERROR)),
		"inspectErrorEffect() should keep the typed failure",
	);
});

Deno.test("inspectErrorEffect() passes values and exceptions through, inspecting nothing", async (t) => {
	for (const [label, effect] of SOURCES.filter(
		([label]) => label !== "Failure",
	)) {
		await t.step(label, () => {
			// Given: an effect that doesn't fail
			let inspected = 0;

			// When: inspecting it
			const result = run(
				TestSubject.inspectErrorEffect(effect, () => {
					inspected++;
					return succeed(0);
				}),
			);

			// Then: it ends as it would have
			assertEquals(inspected, 0, "there should be no typed error to inspect");

			assertEquals(result, run(effect), "the ending should be unchanged");
		});
	}
});

Deno.test("inspectErrorEffect() ends as the inspecting effect does when that fails or throws", () => {
	// Given: inspectors that fail, and throw
	/** The inspector's typed error. */
	const ERROR = "log full";

	// When: each inspects a failure
	const failed = run(
		TestSubject.inspectErrorEffect(fail("bad"), () => fail(ERROR)),
	);
	const threw = run(
		TestSubject.inspectErrorEffect(fail("bad"), () => {
			throw BOOM;
		}),
	);

	// Then: their endings replace the one they inspect
	assertEquals(
		failed,
		Err(fiberError.Failed(ERROR)),
		"the inspector's error should replace the one it inspects",
	);

	assertEquals(
		threw,
		Err(fiberError.Panicked(BOOM)),
		"a throw should replace the failure it inspects",
	);
});

// --- flatten ---

Deno.test("flatten() is andThen() with the identity", async (t) => {
	for (const [label, effect] of SOURCES) {
		await t.step(label, () => {
			// Given: an effect that succeeds with that effect
			const nested = succeed(effect);

			// When: it is flattened, and sequenced by hand
			const flattened = run(TestSubject.flatten(nested));
			const byHand = run(TestSubject.andThen(nested, (inner) => inner));

			// Then: both end as the inner effect does
			assertEquals(flattened, run(effect), "the inner effect should decide");

			assertEquals(flattened, byHand, "both should end the same");
		});
	}
});

Deno.test("flatten() undoes mapping to an effect", () => {
	// Given: an effect mapped to one that reads the same input
	/** The input both effects are run with. */
	const INPUT = 3;

	/** What the first effect succeeds with. */
	const VALUE = 5;

	const source: Effect<number, number, string> = Success(VALUE);
	const add = (value: number) => {
		return new Effect<number, number, string>((input) => {
			return Ready(Ok(input + value));
		});
	};

	// When: it is flattened
	const result = runWith(
		TestSubject.flatten(TestSubject.map(source, add)),
		INPUT,
	);

	// Then: the inner effect ran on the input
	assertEquals(
		result,
		Ok(INPUT + VALUE),
		"the inner effect should run on the input the outer one had",
	);
});
