/**
 * A TypeScript bug, not a promise: in generic code, a step of the wrong type
 * can compile on an `Effect` whose value is a union with a type parameter in
 * it (`Effect<I, T | null, E>`), once a right step was checked off the same
 * receiver, in one chain too, and annotating each step or the function's
 * result doesn't catch it (microsoft/TypeScript#65752, sekhmet #285). Mini's
 * functions accept it too. When `deno check` rejects the step below, the bug
 * is fixed: delete this file, and the bug's passage in the package's
 * `docs/concepts.md`.
 */

import { assertEquals } from "@std/assert";
import { fork } from "@/src/fiber/main/mod.ts";
import { Runtime } from "@/src/runtime/runtime.ts";
import { Scheduler } from "@/src/scheduler/scheduler.ts";
import { sync } from "@/src/scheduler/schedules.ts";
import { type Effect, Failure, Success } from "./mod.ts";

/** A nullable effect, and two fallbacks, one of which gives a `U`. */
interface Fallbacks<T, U, E> {
	/** The receiver */
	readonly effect: Effect<void, T | null, E>;
	/** The fallback that fits, handed the error */
	readonly next: Effect<E, T, E>;
	/** The fallback that doesn't */
	readonly other: Effect<E, U, E>;
}

/** What an effect's fiber settles with, run on a sync runtime. */
function settledValue<T, E>(effect: Effect<void, T, E>): unknown {
	const runtime = new Runtime({
		input: undefined,
		config: { scheduler: new Scheduler({ schedule: sync() }) },
	});
	let value: unknown;
	fork(runtime, effect).join((result) => {
		value = result.isOk() ? result.unwrap() : undefined;
	});

	return value;
}

Deno.test("TypeScript bug #65752: a wrong fallback compiles in one chain on a nullable effect, annotated or not", () => {
	// Given: one chain off a nullable effect, each step and the function's
	// result annotated with the receiver's type
	const or = <T, U, E>({
		effect,
		next,
		other,
	}: Fallbacks<T, U, E>): Effect<void, T | null, E> => {
		const first: Effect<void, T | null, E> = effect.or(next);
		const second: Effect<void, T | null, E> = first.or(other);

		return second;
	};

	// When: called with a number's effect whose right fallback fails, and a
	// string
	const chained = or<number, string, string>({
		effect: Failure("no"),
		next: Failure("again"),
		other: Success("text"),
	});

	// Then: it is typed as a number, and holds the string
	assertEquals(
		typeof settledValue(chained),
		"string",
		"the wrong value should be held while TypeScript's bug is open",
	);
});
