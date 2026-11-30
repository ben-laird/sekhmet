/** The outcome algebra's laws, in method form. */

import * as miniEnum from "@sekhmet/enum/core/mini";
import { Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import {
	all,
	Blocked,
	Cancelled,
	Failed,
	JobEnd,
	Skipped,
	Succeeded,
} from "./mod.ts";

const EVERY_VARIANT: readonly JobEnd<number>[] = [
	Succeeded(1),
	Failed(new Error("boom")),
	Skipped(),
	Blocked(["build"]),
	Cancelled(),
];

Deno.test("main JobEnd is a mini one, and fromMini views a mini one", () => {
	// Given: a mini outcome and a main one
	const fromMini = JobEnd.fromMini(mini.Succeeded(1));
	const main = Succeeded(1);

	// When: each is checked against both classes

	// Then: both are main and mini, so either API accepts them
	assertInstanceOf(
		fromMini,
		JobEnd,
		"fromMini should view a mini outcome as a main JobEnd",
	);

	assertInstanceOf(
		main,
		mini.JobEnd,
		"a main outcome should also be a mini JobEnd",
	);

	assertEquals(
		mini.isSucceeded(main),
		true,
		"the mini API should read a main outcome",
	);

	assertEquals(
		fromMini.isSucceeded(),
		true,
		"a viewed mini outcome should keep its variant",
	);
});

Deno.test("each class has a true complement", () => {
	// Given: one outcome of every variant
	for (const outcome of EVERY_VARIANT) {
		// When: each pair is asked

		// Then: exactly one of each pair holds
		assert(
			outcome.isPassing() !== outcome.isFailing(),
			"an outcome should be either passing or failing, never both",
		);

		assert(
			outcome.isHealthy() !== outcome.isUnhealthy(),
			"an outcome should be either healthy or unhealthy, never both",
		);
	}

	// Then: cancelled is the one healthy-but-failing variant
	assert(
		Cancelled().isHealthy() && Cancelled().isFailing(),
		"a cancellation should be healthy yet failing",
	);
});

Deno.test("all: every success gives the values, typed per key", () => {
	// Given: two successes
	/** The version job's value. */
	const VERSION = "1.2.0";

	/** The build job's output directory. */
	const OUT_DIR = "dist";

	const outcomes = {
		version: Succeeded(VERSION),
		build: Succeeded({ outDir: OUT_DIR }),
	};

	// When: they're combined
	const combined = all(outcomes);

	// Then: one main success holding both, typed per key
	const version: string = combined.succeeded().unwrap().version;

	assertEquals(
		version,
		VERSION,
		"the combined success should read each key's value",
	);

	assertEquals(
		combined,
		Succeeded({ version: VERSION, build: { outDir: OUT_DIR } }),
		"all successes should combine into one success keyed like its input",
	);
});

Deno.test("toResult keeps the reason a job didn't succeed", () => {
	// Given: a blocked job and a successful one
	/** The job the blocked one waited on. */
	const BLOCKER = "build";

	/** The successful job's value. */
	const OUT_DIR = "dist";

	// When: each is handed to Result-speaking code
	const blocked = Blocked([BLOCKER]).toResult();
	const ok = Succeeded(OUT_DIR).toResult();

	// Then: Err carries the main outcome; Ok carries the value
	assert(blocked.isErr(), "a blocked job should become Err");

	assertEquals(
		blocked.err().unwrap().blocked().unwrap(),
		[BLOCKER],
		"the Err should carry the main outcome that kept the job from succeeding",
	);

	assertEquals(ok.unwrap(), OUT_DIR, "a success should become Ok of its value");
});

Deno.test("predicates narrow, as Result's isOk does", () => {
	// Given: an outcome whose variant is unknown statically
	/** The success's value, a string. */
	const OUT_DIR = "dist";

	/** The job a blocked job waited on. */
	const BLOCKER = "build";

	const outcome: JobEnd<string | number> = Succeeded(OUT_DIR);

	// When: it's checked with a refining predicate
	if (outcome.isSucceededAnd((v): v is string => typeof v === "string")) {
		// Then: union() reads the narrowed value with no further checks
		const value: string = miniEnum.union(outcome);

		assertEquals(value, OUT_DIR, "the narrowed value should be the success's");
	}

	// Then: a non-success narrows to the outcome's own payload
	const blocked: JobEnd<number> = Blocked([BLOCKER]);
	if (blocked.isBlocked()) {
		const by: readonly string[] = miniEnum.union(blocked);

		assertEquals(
			by,
			[BLOCKER],
			"a narrowed Blocked should read the keys it waited on",
		);
	}
});

Deno.test("map touches only a success", () => {
	// Given: a success and a skip

	// When: both are mapped

	// Then: the success's value changes; the skip passes through
	assertEquals(
		Succeeded(2).map((n) => n * 10),
		Succeeded(20),
		"map should change a success's value",
	);
	const skipped = Skipped<number>().map(() => 1);

	assert(skipped.isSkipped(), "map should pass a skip through");
});

Deno.test("catchFailure folds Failed into the value, and out of the type", () => {
	// Given: every variant

	// When: each has its failure caught, then is matched with root match
	const lines = EVERY_VARIANT.map((outcome) => {
		return miniEnum.match(outcome.catchFailure())({
			// Then: no Failed arm is needed
			Succeeded: (result) => {
				if (result.isOk()) return `ok ${result.unwrap()}`;
				return "caught";
			},
			Skipped: () => "skipped",
			Blocked: (by) => `blocked by ${by.join(", ")}`,
			Cancelled: () => "cancelled",
		});
	});

	// Then: the failure became a success holding Err, still a main outcome
	assertEquals(
		lines,
		["ok 1", "caught", "skipped", "blocked by build", "cancelled"],
		"only the failure should change, becoming a success",
	);

	assert(
		Failed(new Error("boom")).catchFailure().isSucceeded(),
		"a caught failure should be Succeeded",
	);
});

Deno.test("catchFailure hands out a main Result, leaving the value inside alone", () => {
	// Given: a success holding a mini JobEnd of its own, one holding a mini
	// Result of its own, and a failure
	const own = mini.Succeeded(mini.Failed<number>(new Error("inner")));
	const ownResult = miniResult.Ok<number, string>(7);
	const failed = Failed<number>(new Error("boom"));

	// When: each has its failure caught
	const kept = Succeeded(own).catchFailure();
	const keptOwnResult = Succeeded(ownResult).catchFailure();
	const caught = failed.catchFailure();

	// Then: the Result catchFailure built is main, read with methods, and the
	// user's value inside it is the same value, unconverted
	const keptResult = kept.succeeded().unwrap();
	const caughtResult = caught.succeeded().unwrap();

	assertInstanceOf(
		keptResult,
		Result,
		"a kept success's Result should be main",
	);

	assertInstanceOf(
		caughtResult,
		Result,
		"a caught failure's Result should be main",
	);

	assertEquals(caughtResult.isErr(), true, "a caught failure should hold Err");

	assertStrictEquals(
		keptResult.unwrap(),
		own,
		"the user's value inside should be the identical value",
	);

	assertEquals(
		keptResult.unwrap() instanceof JobEnd,
		false,
		"the user's mini JobEnd inside should not be converted to main",
	);

	assertInstanceOf(kept, JobEnd, "catchFailure should return a main JobEnd");

	// Then: a user's own mini Result is wrapped, not converted: only the
	// outer Result is main, and the inner one is the identical mini value
	const outer = keptOwnResult.succeeded().unwrap();

	assertInstanceOf(outer, Result, "the outer Result should be main");

	assertStrictEquals(
		outer.unwrap(),
		ownResult,
		"the user's mini Result inside should be the identical value",
	);

	assertEquals(
		outer.unwrap() instanceof Result,
		false,
		"the user's mini Result inside should not be converted to main",
	);
});

Deno.test("unwraps read each payload, and an OrElse fallback gets a main JobEnd", () => {
	// Given: a success, a failure and a blocked outcome
	/** What the succeeding job returned. */
	const OUT_DIR = "dist";

	/** The job a blocked job waited on. */
	const BLOCKER = "lint";

	const failure = new Error("boom");
	const blocked = Blocked<string>([BLOCKER]);

	// When: each is unwrapped by its own variant, and the blocked one as a success
	let seen: unknown;
	const fallback = blocked.unwrapSucceededOrElse((other) => {
		seen = other;

		return OUT_DIR;
	});

	// Then: each gives its payload, and the fallback saw the main outcome
	assertEquals(
		Succeeded(OUT_DIR).unwrapSucceeded(),
		OUT_DIR,
		"unwrapSucceeded should give a success's value",
	);

	assertStrictEquals(
		Failed<string>(failure).expectFailed("should have failed"),
		failure,
		"expectFailed should give a failure's error",
	);

	assertEquals(
		blocked.unwrapBlockedOr([]),
		[BLOCKER],
		"unwrapBlockedOr should give the needs that blocked it",
	);

	assertEquals(fallback, OUT_DIR, "a blocked outcome should fall back");

	assertInstanceOf(
		seen,
		JobEnd,
		"the OrElse fallback should be given a main JobEnd",
	);
});

Deno.test("constructors take the success type, as None<T>() does", () => {
	// Given: an outcome declared before its job has run
	/** The value the job succeeds with. */
	const ANSWER = 42;

	let outcome = Skipped<number>();

	// When: it's reassigned once the job succeeds
	outcome = Succeeded(ANSWER);

	// Then: the binding was a JobEnd<number> from the start
	const typed: JobEnd<number> = outcome;

	assertEquals(
		typed,
		Succeeded(ANSWER),
		"a binding typed by Skipped<number>() should hold a later success",
	);
});
