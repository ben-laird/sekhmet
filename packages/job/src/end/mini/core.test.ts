import { union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import {
	Blocked,
	Cancelled,
	Failed,
	JobEnd,
	Skipped,
	Succeeded,
} from "./core.ts";

Deno.test("each constructor builds its variant with its payload", () => {
	// Given: a payload for each variant that carries one
	/** What the succeeding job returned. */
	const OUT_DIR = "dist";

	/** The job a blocked job waited on. */
	const BLOCKER = "lint";

	const failure = new Error("boom");

	// When: every constructor is called
	const outcomes = [
		Succeeded(OUT_DIR),
		Failed(failure),
		Skipped(),
		Blocked([BLOCKER]),
		Cancelled(),
	];

	// Then: each is a JobEnd of its kind, holding its payload
	for (const outcome of outcomes) {
		assertInstanceOf(
			outcome,
			JobEnd,
			"every constructor should build a JobEnd",
		);
	}

	assertEquals(
		outcomes.map(unionKinds),
		["Succeeded", "Failed", "Skipped", "Blocked", "Cancelled"],
		"each constructor should build the variant it is named for",
	);

	assertEquals(
		outcomes.map(union),
		[OUT_DIR, failure, undefined, [BLOCKER], undefined],
		"each variant should hold the payload its constructor was given",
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
