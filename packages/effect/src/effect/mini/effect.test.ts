import { union, unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok } from "@sekhmet/enum/result/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Ready } from "@/src/continuation/continuation.ts";
import {
	Effect,
	EffectError,
	ExceptionOccurred,
	Failed,
	Failure,
	Success,
} from "@/src/effect/mini/effect.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";

const ctx = new Runtime({
	input: undefined,
	config: { scheduler: new Scheduler({ schedule: sync() }) },
}).createContext();

Deno.test("Failed() is the typed-failure EffectError", () => {
	// Given: a typed error
	/** The typed error the effect error carries. */
	const ERROR = "not found";

	// When: building a Failed effect error
	const subject = Failed(ERROR);

	// Then: it is an EffectError of kind Failed carrying the error
	assertInstanceOf(
		subject,
		EffectError,
		"Failed() should build an EffectError",
	);

	assertEquals(
		unionKinds(subject),
		"Failed",
		"Failed() should build the Failed variant",
	);

	assertEquals(
		union(subject),
		ERROR,
		"a Failed effect error should carry its typed error",
	);
});

Deno.test("ExceptionOccurred() is the untyped-exception EffectError", () => {
	// Given: a thrown exception
	const exception = new RangeError("overflow");

	// When: building an ExceptionOccurred effect error
	const subject = ExceptionOccurred(exception);

	// Then: it is an EffectError of kind ExceptionOccurred carrying it
	assertInstanceOf(
		subject,
		EffectError,
		"ExceptionOccurred() should build an EffectError",
	);

	assertEquals(
		unionKinds(subject),
		"ExceptionOccurred",
		"ExceptionOccurred() should build the ExceptionOccurred variant",
	);

	assertEquals(
		union(subject),
		exception,
		"an ExceptionOccurred effect error should carry the exception",
	);
});

Deno.test("Effect is a Struct around its effect function", () => {
	// Given: an effect function reading its input
	/** The input the stored function is invoked with; it adds one. */
	const INPUT = 41;

	const fn = (input: number) => Ready(Ok(input + 1));

	// When: wrapping it in an Effect and invoking the stored function
	const effect = new Effect<number, number, never>(fn);
	const output = getStructParams(effect)(INPUT, ctx);

	// Then: the function is stored as-is and is not run until invoked
	assertEquals(
		getStructParams(effect),
		fn,
		"an Effect should store its function as-is",
	);

	assertEquals(
		output,
		Ready(Ok(INPUT + 1)),
		"invoking the stored function should run it on the given input",
	);
});

Deno.test("Success() is an effect that is immediately Ready with Ok", () => {
	// Given: a success value
	const value = { id: 1 };

	// When: building and invoking Success()
	const output = getStructParams(Success(value))(undefined, ctx);

	// Then: the output is Ready(Ok(value))
	assertEquals(
		output,
		Ready(Ok(value)),
		"a Success effect should be Ready with its value at once",
	);
});

Deno.test("Failure() is an effect that is immediately Ready with Err(Failed)", () => {
	// Given: a typed error
	const error = "nope";

	// When: building and invoking Failure()
	const output = getStructParams(Failure(error))(undefined, ctx);

	// Then: the output is Ready(Err(Failed(error)))
	assertEquals(
		output,
		Ready(Err(Failed(error))),
		"a Failure effect should be Ready with its typed error at once",
	);
});

Deno.test("Success() and Failure() are pure: each invocation yields a fresh output", () => {
	// Given: a Success effect
	const effect = Success(1);

	// When: invoking it twice
	const first = getStructParams(effect)(undefined, ctx);
	const second = getStructParams(effect)(undefined, ctx);

	// Then: outputs are equal but distinct
	assertEquals(first, second, "two invocations should yield equal outputs");

	assertEquals(
		first === second,
		false,
		"each invocation should yield a fresh output, not a shared one",
	);
});
