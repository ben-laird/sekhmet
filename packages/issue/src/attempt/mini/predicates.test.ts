import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertFalse } from "@std/assert";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "./core.ts";
import {
	isAlreadyHandled,
	isAlreadyHandledAnd,
	isFailed,
	isFailedAnd,
	isHandled,
	isHandledAnd,
	isPanicked,
	isPanickedAnd,
	isResolved,
	isResolvedAnd,
} from "./predicates.ts";

Deno.test("each variant predicate holds for its variant only", () => {
	// Given: one attempt of each variant
	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(8080),
		Handled(8080),
		Failed("offline"),
	];

	// When: each predicate is asked of each

	// Then: it holds for its own variant only
	assertEquals(
		attempts.map(isAlreadyHandled),
		[true, false, false],
		"isAlreadyHandled should hold for the AlreadyHandled attempt only",
	);

	assertEquals(
		attempts.map(isHandled),
		[false, true, false],
		"isHandled should hold for the Handled attempt only",
	);

	assertEquals(
		attempts.map(isFailed),
		[false, false, true],
		"isFailed should hold for the Failed attempt only",
	);
});

Deno.test("isResolved holds for both handled variants", () => {
	// Given: one attempt of each variant
	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(8080),
		Handled(8080),
		Failed("offline"),
	];

	// When: isResolved is asked of each

	// Then: it holds for AlreadyHandled and Handled, not Failed
	assertEquals(
		attempts.map(isResolved),
		[true, true, false],
		"isResolved should hold for both handled variants and not for Failed",
	);
});

Deno.test("the …And forms also test the value held", () => {
	// Given: a predicate on the residue and one on the error
	/** A port above {@linkcode PRIVILEGED_PORT_LIMIT}, held by the handled attempts. */
	const PORT = 8080;

	/** A port at or below {@linkcode PRIVILEGED_PORT_LIMIT}, which `highPort` rejects. */
	const LOW_PORT = 80;

	/** The highest port `highPort` rejects. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	/** The error `offline` accepts. */
	const OFFLINE = "offline";

	const already: Attempt<number, string> = AlreadyHandled(PORT);
	const handled: Attempt<number, string> = Handled(PORT);
	const failed: Attempt<number, string> = Failed(OFFLINE);
	const highPort = (port: number): boolean => port > PRIVILEGED_PORT_LIMIT;
	const offline = (error: string): boolean => error === OFFLINE;

	// When: each …And form is asked of each attempt

	// Then: it holds only for its variant with a value that passes
	assert(
		isAlreadyHandledAnd(already, highPort),
		"an AlreadyHandled attempt with a high port should pass isAlreadyHandledAnd",
	);

	assertFalse(
		isAlreadyHandledAnd(AlreadyHandled(LOW_PORT), highPort),
		"an AlreadyHandled attempt with a low port should fail isAlreadyHandledAnd",
	);

	assertFalse(
		isAlreadyHandledAnd(handled, highPort),
		"a Handled attempt should fail isAlreadyHandledAnd",
	);

	assert(
		isHandledAnd(handled, highPort),
		"a Handled attempt with a high port should pass isHandledAnd",
	);

	assertFalse(
		isHandledAnd(Handled(LOW_PORT), highPort),
		"a Handled attempt with a low port should fail isHandledAnd",
	);

	assertFalse(
		isHandledAnd(already, highPort),
		"an AlreadyHandled attempt should fail isHandledAnd",
	);

	assert(
		isFailedAnd(failed, offline),
		"a Failed attempt with the offline error should pass isFailedAnd",
	);

	assertFalse(
		isFailedAnd(Failed("timeout"), offline),
		"a Failed attempt with another error should fail isFailedAnd",
	);

	assertFalse(
		isFailedAnd(handled, offline),
		"a Handled attempt should fail isFailedAnd",
	);

	assert(
		isResolvedAnd(already, highPort),
		"an AlreadyHandled attempt with a high port should pass isResolvedAnd",
	);

	assert(
		isResolvedAnd(handled, highPort),
		"a Handled attempt with a high port should pass isResolvedAnd",
	);

	assertFalse(
		isResolvedAnd(Handled(LOW_PORT), highPort),
		"a Handled attempt with a low port should fail isResolvedAnd",
	);

	assertFalse(
		isResolvedAnd(failed, highPort),
		"a Failed attempt should fail isResolvedAnd",
	);
});

Deno.test("the predicates narrow the variant and the type parameters", () => {
	// Given: attempts typed with both parameters
	/** The port the handled attempts hold. */
	const PORT = 8080;

	/** The error the failed attempt holds. */
	const OFFLINE = "offline";

	const handled: Attempt<number, string> = Handled(PORT);
	const failed: Attempt<number, string> = Failed(OFFLINE);
	const attempt: Attempt<number | string, string> = Handled(PORT);

	// When: narrowing with predicates

	// Then: the value reads directly, and the other parameter is never
	if (isResolved(handled)) {
		const residue: number = union(handled);
		const wider: Attempt<number, Error> = handled;

		assertEquals(
			residue,
			PORT,
			"isResolved should narrow to a residue that reads directly",
		);

		assertEquals(
			wider,
			handled,
			"a resolved attempt should widen to any error type unchanged",
		);
	}
	if (isFailed(failed)) {
		const error: string = union(failed);
		const wider: Attempt<boolean, string> = failed;

		assertEquals(
			error,
			OFFLINE,
			"isFailed should narrow to an error that reads directly",
		);

		assertEquals(
			wider,
			failed,
			"a failed attempt should widen to any residue type unchanged",
		);
	}
	if (isHandledAnd(attempt, (r): r is number => typeof r === "number")) {
		const port: number = union(attempt);

		assertEquals(
			port,
			PORT,
			"a type-guard predicate should narrow the residue's type",
		);
	}
});

Deno.test("the …And forms keep a narrowed attempt in their false branch", () => {
	// Given: attempts already narrowed to their variant
	/** The port the handled attempts hold, above {@linkcode PRIVILEGED_PORT_LIMIT}. */
	const PORT = 8080;

	/** The port the failing predicates must stay under. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	/** The error the failed attempt holds. */
	const OFFLINE = "offline";

	const alreadyAttempt: Attempt<number, string> = AlreadyHandled(PORT);
	const resolvedAttempt: Attempt<number, string> = Handled(PORT);
	const failedAttempt: Attempt<number, string> = Failed(OFFLINE);

	assert(
		isAlreadyHandled(alreadyAttempt),
		"the AlreadyHandled attempt should narrow to its variant",
	);

	assert(
		isHandled(resolvedAttempt),
		"the Handled attempt should narrow to its variant",
	);

	assert(
		isFailed(failedAttempt),
		"the Failed attempt should narrow to its variant",
	);

	// When: an …And form's predicate fails on each

	// Then: the false branch still holds the narrowed attempt, not never
	if (
		!isAlreadyHandledAnd(alreadyAttempt, (port) => port < PRIVILEGED_PORT_LIMIT)
	) {
		const port: number = union(alreadyAttempt);
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = alreadyAttempt;

		assertEquals(
			port,
			PORT,
			"isAlreadyHandledAnd's false branch should still read the residue",
		);
	} else {
		assert(false, "8080 shouldn't pass as a low port");
	}
	if (!isHandledAnd(resolvedAttempt, (port) => port < PRIVILEGED_PORT_LIMIT)) {
		const port: number = union(resolvedAttempt);
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = resolvedAttempt;

		assertEquals(
			port,
			PORT,
			"isHandledAnd's false branch should still read the residue",
		);
	} else {
		assert(false, "8080 shouldn't pass as a low port");
	}
	if (!isResolvedAnd(resolvedAttempt, (port) => port < PRIVILEGED_PORT_LIMIT)) {
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = resolvedAttempt;

		assertEquals(
			union(resolvedAttempt),
			PORT,
			"isResolvedAnd's false branch should still read the residue",
		);
	}
	if (!isFailedAnd(failedAttempt, (error) => error === "timeout")) {
		const error: string = union(failedAttempt);
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = failedAttempt;

		assertEquals(
			error,
			OFFLINE,
			"isFailedAnd's false branch should still read the error",
		);
	} else {
		assert(false, "offline shouldn't pass as a timeout");
	}
});

Deno.test("isPanicked() holds for Panicked only, and isResolved() not for it", () => {
	// Given: a panicked attempt and the other variants
	const bug = new Error("bad cache");
	const failed: Attempt<number, string> = Failed("offline");
	const panicked: Attempt<number, string> = Panicked(bug);
	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(8080),
		Handled(8080),
		failed,
		panicked,
	];

	// When: each predicate is asked of each

	// Then: isPanicked holds for Panicked only, and no other predicate does
	assertEquals(
		attempts.map(isPanicked),
		[false, false, false, true],
		"isPanicked should hold for the Panicked attempt only",
	);

	assertFalse(
		isResolved(panicked),
		"a Panicked attempt should not count as resolved",
	);

	assertFalse(
		isFailed(panicked),
		"a Panicked attempt should not count as failed",
	);

	assert(
		isPanickedAnd(panicked, (payload) => payload === bug),
		"isPanickedAnd should pass when its predicate accepts the payload",
	);

	assertFalse(
		isPanickedAnd(panicked, (payload) => payload === "other"),
		"isPanickedAnd should fail when its predicate rejects the payload",
	);

	assertFalse(
		isPanickedAnd(failed, () => true),
		"a Failed attempt should fail isPanickedAnd whatever the predicate",
	);
});

Deno.test("isPanicked() narrows, and isPanickedAnd() keeps a narrowed attempt", () => {
	// Given: an attempt typed as any variant
	/** The payload the attempt panicked with. */
	const PAYLOAD = "bad cache";

	const attempt: Attempt<number, string> = Panicked(PAYLOAD);

	// When: narrowed with isPanicked, then tested with a failing predicate

	// Then: the payload reads directly, both parameters are never, and the
	// false branch still holds the narrowed attempt
	if (isPanicked(attempt)) {
		const payload: unknown = union(attempt);
		const wider: Attempt<boolean, Error> = attempt;

		assertEquals(
			payload,
			PAYLOAD,
			"isPanicked should narrow to a payload that reads directly",
		);

		assertEquals(
			wider,
			attempt,
			"a panicked attempt should widen to any residue and error unchanged",
		);
		if (!isPanickedAnd(attempt, (p) => p === "other")) {
			// @ts-expect-error: the narrowed attempt isn't collapsed to never
			const _gone: never = attempt;

			assertEquals(
				union(attempt),
				PAYLOAD,
				"isPanickedAnd's false branch should still read the payload",
			);
		}
	} else {
		assert(false, "a Panicked attempt should narrow");
	}
});
