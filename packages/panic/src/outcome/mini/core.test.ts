/**
 * The two variants of `Outcome<T, P>`: `Ok` for work that returned without
 * panicking, and `Panicked` for a caught panic's payload.
 */

import { Enum } from "@sekhmet/enum/core/mini/core";
import { match, unionKinds } from "@sekhmet/enum/core/mini/exit";
import * as result from "@sekhmet/enum/result/mini/core";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "@/src/outcome/mini/core.ts";

Deno.test("the constructors build each variant of an Outcome", () => {
	// Given: a value and a payload

	// When: building each variant
	const subject: TestSubject.Outcome<number, Error>[] = [
		TestSubject.Ok(1),
		TestSubject.Panicked(new Error("p")),
	];

	// Then: each is an Outcome and an Enum of the matching kind
	for (const outcome of subject) {
		assertInstanceOf(
			outcome,
			TestSubject.Outcome,
			"every variant should be an Outcome",
		);

		assertInstanceOf(outcome, Enum, "every variant should be an Enum");
	}

	assertEquals(
		subject.map(unionKinds),
		["Ok", "Panicked"],
		"each constructor should build the variant it is named for",
	);
});

Deno.test("each constructor leaves the other channel never", () => {
	// Given: one variant of each kind
	/** One Outcome per variant: Ok and Panicked. */
	const VARIANTS = 2;

	// When: building them without type arguments
	const ok = TestSubject.Ok(1);
	const panicked = TestSubject.Panicked(new Error("p"));

	// Then: the channel each doesn't hold is never, so each fits any Outcome
	assertType<IsExact<typeof ok, TestSubject.Outcome<number, never>>>(true);
	assertType<IsExact<typeof panicked, TestSubject.Outcome<never, Error>>>(true);
	const all: TestSubject.Outcome<number, Error>[] = [ok, panicked];

	assertEquals(
		all.length,
		VARIANTS,
		"every variant should fit one wider Outcome type",
	);
});

Deno.test("an Outcome's payload type defaults to unknown", () => {
	// Given: an Outcome type with one type argument
	type Subject = TestSubject.Outcome<number>;

	// When: holding a panic of any payload in it
	const outcome: Subject = TestSubject.Panicked(Symbol("anything"));

	// Then: P is unknown
	assertType<IsExact<Subject, TestSubject.Outcome<number, unknown>>>(true);

	assertEquals(
		unionKinds(outcome),
		"Panicked",
		"an Outcome with a default payload type should hold a panic of any payload",
	);
});

Deno.test("match() needs an arm for each of the two variants", () => {
	// Given: an Outcome of each variant
	const outcomes: TestSubject.Outcome<number>[] = [
		TestSubject.Ok(1),
		TestSubject.Panicked("p"),
	];

	// When: matching each
	const subject = outcomes.map((outcome) => {
		return match(outcome)({
			Ok: (value) => `ok ${value}`,
			Panicked: (payload) => `panicked ${String(payload)}`,
		});
	});

	// Then: each arm saw its own value
	assertEquals(
		subject,
		["ok 1", "panicked p"],
		"each variant should reach its own arm with its own value",
	);
});

Deno.test("fallible work is an Outcome of a Result, its three cases apart", () => {
	// Given: the three things fallible work under a boundary can come to
	const outcomes: TestSubject.Outcome<result.Result<number, string>>[] = [
		TestSubject.Ok(result.Ok(1)),
		TestSubject.Ok(result.Err("e")),
		TestSubject.Panicked("p"),
	];

	// When: matching the Outcome, then the Result inside an Ok
	const subject = outcomes.map((outcome) => {
		return match(outcome)({
			Ok: (returned) => {
				return match(returned)({
					Ok: (value) => `ok ${value}`,
					Err: (error) => `err ${error}`,
				});
			},
			Panicked: (payload) => `panicked ${String(payload)}`,
		});
	});

	// Then: a returned error and a panic each reach their own arm
	assertEquals(
		subject,
		["ok 1", "err e", "panicked p"],
		"a returned Err should stay apart from a panic",
	);
});
