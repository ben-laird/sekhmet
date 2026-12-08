/**
 * The JobEvent unwraps: each gives what its variant names, and panics or
 * falls back on another kind.
 */
import { code, message, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { Succeeded } from "@/src/end/mini/core.ts";
import {
	Blocked,
	type BlockedEvent,
	Cancelled,
	type CancelledEvent,
	Finished,
	type FinishedEvent,
	Skipped,
	type SkippedEvent,
	Started,
	type StartedEvent,
	type StepEvent,
	StepFailed,
	type StepFailedEvent,
	StepStarted,
	StepSucceeded,
} from "./core.ts";
import {
	expectBlocked,
	expectCancelled,
	expectFinished,
	expectSkipped,
	expectStarted,
	expectStepFailed,
	expectStepStarted,
	expectStepSucceeded,
	unwrapBlocked,
	unwrapBlockedOr,
	unwrapBlockedOrElse,
	unwrapCancelled,
	unwrapCancelledOr,
	unwrapCancelledOrElse,
	unwrapFinished,
	unwrapFinishedOr,
	unwrapFinishedOrElse,
	unwrapSkipped,
	unwrapSkippedOr,
	unwrapSkippedOrElse,
	unwrapStarted,
	unwrapStartedOr,
	unwrapStartedOrElse,
	unwrapStepFailed,
	unwrapStepFailedOr,
	unwrapStepFailedOrElse,
	unwrapStepStarted,
	unwrapStepStartedOr,
	unwrapStepStartedOrElse,
	unwrapStepSucceeded,
	unwrapStepSucceededOr,
	unwrapStepSucceededOrElse,
} from "./unwrap.ts";

/** What the shared `Started` event names. */
const STARTED: StartedEvent = { job: "build" };

/** What the shared `StepStarted` event names. */
const STEP_STARTED: StepEvent = { job: "build", step: "compile" };

/** What the shared `StepSucceeded` event names. */
const STEP_SUCCEEDED: StepEvent = { job: "build", step: "compile" };

/** What the shared `StepFailed` event names. */
const STEP_FAILED: StepFailedEvent = {
	job: "build",
	step: "compile",
	error: "exit 1",
};

/** What the shared `Finished` event names. */
const FINISHED: FinishedEvent = { job: "build", outcome: Succeeded(0) };

/** What the shared `Skipped` event names. */
const SKIPPED: SkippedEvent = { job: "deploy" };

/** What the shared `Blocked` event names. */
const BLOCKED: BlockedEvent = { job: "deploy", blockedBy: ["build"] };

/** What the shared `Cancelled` event names. */
const CANCELLED: CancelledEvent = { job: "deploy" };

Deno.test("the Started unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Started event and one of another kind
	const held = Started(STARTED);
	const other = StepStarted(STEP_STARTED);

	// When: each is unwrapped

	// Then: the Started one gives what it names; the other panics or falls back
	await t.step("expectStarted and unwrapStarted", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Started";

		assertEquals(
			expectStarted(held, EXPECTATION),
			STARTED,
			"expectStarted should give what a Started event names",
		);

		assertEquals(
			unwrapStarted(held),
			STARTED,
			"unwrapStarted should give what a Started event names",
		);

		assertThrows(
			() => expectStarted(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectStarted on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapStarted(other),
			Panic,
			"JobEvent unwrapStarted failed!",
			"unwrapStarted on another kind should panic",
		);
	});

	await t.step("unwrapStartedOr and unwrapStartedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: StartedEvent = { job: "none" };

		assertEquals(
			unwrapStartedOr(held, FALLBACK),
			STARTED,
			"unwrapStartedOr should give a Started event's own value",
		);

		assertStrictEquals(
			unwrapStartedOr(other, FALLBACK),
			FALLBACK,
			"unwrapStartedOr should fall back on another kind",
		);

		assertEquals(
			unwrapStartedOrElse(held, () => FALLBACK),
			STARTED,
			"unwrapStartedOrElse should give a Started event's own value",
		);

		assertStrictEquals(
			unwrapStartedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapStartedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the StepStarted unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a StepStarted event and one of another kind
	const held = StepStarted(STEP_STARTED);
	const other = StepSucceeded(STEP_SUCCEEDED);

	// When: each is unwrapped

	// Then: the StepStarted one gives what it names; the other panics or falls back
	await t.step("expectStepStarted and unwrapStepStarted", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be StepStarted";

		assertEquals(
			expectStepStarted(held, EXPECTATION),
			STEP_STARTED,
			"expectStepStarted should give what a StepStarted event names",
		);

		assertEquals(
			unwrapStepStarted(held),
			STEP_STARTED,
			"unwrapStepStarted should give what a StepStarted event names",
		);

		assertThrows(
			() => expectStepStarted(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectStepStarted on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapStepStarted(other),
			Panic,
			"JobEvent unwrapStepStarted failed!",
			"unwrapStepStarted on another kind should panic",
		);
	});

	await t.step("unwrapStepStartedOr and unwrapStepStartedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: StepEvent = { job: "none", step: "none" };

		assertEquals(
			unwrapStepStartedOr(held, FALLBACK),
			STEP_STARTED,
			"unwrapStepStartedOr should give a StepStarted event's own value",
		);

		assertStrictEquals(
			unwrapStepStartedOr(other, FALLBACK),
			FALLBACK,
			"unwrapStepStartedOr should fall back on another kind",
		);

		assertEquals(
			unwrapStepStartedOrElse(held, () => FALLBACK),
			STEP_STARTED,
			"unwrapStepStartedOrElse should give a StepStarted event's own value",
		);

		assertStrictEquals(
			unwrapStepStartedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapStepStartedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the StepSucceeded unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a StepSucceeded event and one of another kind
	const held = StepSucceeded(STEP_SUCCEEDED);
	const other = StepFailed(STEP_FAILED);

	// When: each is unwrapped

	// Then: the StepSucceeded one gives what it names; the other panics or falls back
	await t.step("expectStepSucceeded and unwrapStepSucceeded", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be StepSucceeded";

		assertEquals(
			expectStepSucceeded(held, EXPECTATION),
			STEP_SUCCEEDED,
			"expectStepSucceeded should give what a StepSucceeded event names",
		);

		assertEquals(
			unwrapStepSucceeded(held),
			STEP_SUCCEEDED,
			"unwrapStepSucceeded should give what a StepSucceeded event names",
		);

		assertThrows(
			() => expectStepSucceeded(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectStepSucceeded on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapStepSucceeded(other),
			Panic,
			"JobEvent unwrapStepSucceeded failed!",
			"unwrapStepSucceeded on another kind should panic",
		);
	});

	await t.step("unwrapStepSucceededOr and unwrapStepSucceededOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: StepEvent = { job: "none", step: "none" };

		assertEquals(
			unwrapStepSucceededOr(held, FALLBACK),
			STEP_SUCCEEDED,
			"unwrapStepSucceededOr should give a StepSucceeded event's own value",
		);

		assertStrictEquals(
			unwrapStepSucceededOr(other, FALLBACK),
			FALLBACK,
			"unwrapStepSucceededOr should fall back on another kind",
		);

		assertEquals(
			unwrapStepSucceededOrElse(held, () => FALLBACK),
			STEP_SUCCEEDED,
			"unwrapStepSucceededOrElse should give a StepSucceeded event's own value",
		);

		assertStrictEquals(
			unwrapStepSucceededOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapStepSucceededOrElse should fall back on another kind",
		);
	});
});

Deno.test("the StepFailed unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a StepFailed event and one of another kind
	const held = StepFailed(STEP_FAILED);
	const other = Finished(FINISHED);

	// When: each is unwrapped

	// Then: the StepFailed one gives what it names; the other panics or falls back
	await t.step("expectStepFailed and unwrapStepFailed", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be StepFailed";

		assertEquals(
			expectStepFailed(held, EXPECTATION),
			STEP_FAILED,
			"expectStepFailed should give what a StepFailed event names",
		);

		assertEquals(
			unwrapStepFailed(held),
			STEP_FAILED,
			"unwrapStepFailed should give what a StepFailed event names",
		);

		assertThrows(
			() => expectStepFailed(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectStepFailed on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapStepFailed(other),
			Panic,
			"JobEvent unwrapStepFailed failed!",
			"unwrapStepFailed on another kind should panic",
		);
	});

	await t.step("unwrapStepFailedOr and unwrapStepFailedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: StepFailedEvent = {
			job: "none",
			step: "none",
			error: undefined,
		};

		assertEquals(
			unwrapStepFailedOr(held, FALLBACK),
			STEP_FAILED,
			"unwrapStepFailedOr should give a StepFailed event's own value",
		);

		assertStrictEquals(
			unwrapStepFailedOr(other, FALLBACK),
			FALLBACK,
			"unwrapStepFailedOr should fall back on another kind",
		);

		assertEquals(
			unwrapStepFailedOrElse(held, () => FALLBACK),
			STEP_FAILED,
			"unwrapStepFailedOrElse should give a StepFailed event's own value",
		);

		assertStrictEquals(
			unwrapStepFailedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapStepFailedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Finished unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Finished event and one of another kind
	const held = Finished(FINISHED);
	const other = Skipped(SKIPPED);

	// When: each is unwrapped

	// Then: the Finished one gives what it names; the other panics or falls back
	await t.step("expectFinished and unwrapFinished", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Finished";

		assertEquals(
			expectFinished(held, EXPECTATION),
			FINISHED,
			"expectFinished should give what a Finished event names",
		);

		assertEquals(
			unwrapFinished(held),
			FINISHED,
			"unwrapFinished should give what a Finished event names",
		);

		assertThrows(
			() => expectFinished(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectFinished on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapFinished(other),
			Panic,
			"JobEvent unwrapFinished failed!",
			"unwrapFinished on another kind should panic",
		);
	});

	await t.step("unwrapFinishedOr and unwrapFinishedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: FinishedEvent = { job: "none", outcome: Succeeded(1) };

		assertEquals(
			unwrapFinishedOr(held, FALLBACK),
			FINISHED,
			"unwrapFinishedOr should give a Finished event's own value",
		);

		assertStrictEquals(
			unwrapFinishedOr(other, FALLBACK),
			FALLBACK,
			"unwrapFinishedOr should fall back on another kind",
		);

		assertEquals(
			unwrapFinishedOrElse(held, () => FALLBACK),
			FINISHED,
			"unwrapFinishedOrElse should give a Finished event's own value",
		);

		assertStrictEquals(
			unwrapFinishedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapFinishedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Skipped unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Skipped event and one of another kind
	const held = Skipped(SKIPPED);
	const other = Blocked(BLOCKED);

	// When: each is unwrapped

	// Then: the Skipped one gives what it names; the other panics or falls back
	await t.step("expectSkipped and unwrapSkipped", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Skipped";

		assertEquals(
			expectSkipped(held, EXPECTATION),
			SKIPPED,
			"expectSkipped should give what a Skipped event names",
		);

		assertEquals(
			unwrapSkipped(held),
			SKIPPED,
			"unwrapSkipped should give what a Skipped event names",
		);

		assertThrows(
			() => expectSkipped(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectSkipped on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapSkipped(other),
			Panic,
			"JobEvent unwrapSkipped failed!",
			"unwrapSkipped on another kind should panic",
		);
	});

	await t.step("unwrapSkippedOr and unwrapSkippedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: SkippedEvent = { job: "none" };

		assertEquals(
			unwrapSkippedOr(held, FALLBACK),
			SKIPPED,
			"unwrapSkippedOr should give a Skipped event's own value",
		);

		assertStrictEquals(
			unwrapSkippedOr(other, FALLBACK),
			FALLBACK,
			"unwrapSkippedOr should fall back on another kind",
		);

		assertEquals(
			unwrapSkippedOrElse(held, () => FALLBACK),
			SKIPPED,
			"unwrapSkippedOrElse should give a Skipped event's own value",
		);

		assertStrictEquals(
			unwrapSkippedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapSkippedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Blocked unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Blocked event and one of another kind
	const held = Blocked(BLOCKED);
	const other = Cancelled(CANCELLED);

	// When: each is unwrapped

	// Then: the Blocked one gives what it names; the other panics or falls back
	await t.step("expectBlocked and unwrapBlocked", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Blocked";

		assertEquals(
			expectBlocked(held, EXPECTATION),
			BLOCKED,
			"expectBlocked should give what a Blocked event names",
		);

		assertEquals(
			unwrapBlocked(held),
			BLOCKED,
			"unwrapBlocked should give what a Blocked event names",
		);

		assertThrows(
			() => expectBlocked(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectBlocked on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapBlocked(other),
			Panic,
			"JobEvent unwrapBlocked failed!",
			"unwrapBlocked on another kind should panic",
		);
	});

	await t.step("unwrapBlockedOr and unwrapBlockedOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: BlockedEvent = { job: "none", blockedBy: [] };

		assertEquals(
			unwrapBlockedOr(held, FALLBACK),
			BLOCKED,
			"unwrapBlockedOr should give a Blocked event's own value",
		);

		assertStrictEquals(
			unwrapBlockedOr(other, FALLBACK),
			FALLBACK,
			"unwrapBlockedOr should fall back on another kind",
		);

		assertEquals(
			unwrapBlockedOrElse(held, () => FALLBACK),
			BLOCKED,
			"unwrapBlockedOrElse should give a Blocked event's own value",
		);

		assertStrictEquals(
			unwrapBlockedOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapBlockedOrElse should fall back on another kind",
		);
	});
});

Deno.test("the Cancelled unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Cancelled event and one of another kind
	const held = Cancelled(CANCELLED);
	const other = Started(STARTED);

	// When: each is unwrapped

	// Then: the Cancelled one gives what it names; the other panics or falls back
	await t.step("expectCancelled and unwrapCancelled", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Cancelled";

		assertEquals(
			expectCancelled(held, EXPECTATION),
			CANCELLED,
			"expectCancelled should give what a Cancelled event names",
		);

		assertEquals(
			unwrapCancelled(held),
			CANCELLED,
			"unwrapCancelled should give what a Cancelled event names",
		);

		assertThrows(
			() => expectCancelled(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectCancelled on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapCancelled(other),
			Panic,
			"JobEvent unwrapCancelled failed!",
			"unwrapCancelled on another kind should panic",
		);
	});

	await t.step("unwrapCancelledOr and unwrapCancelledOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: CancelledEvent = { job: "none" };

		assertEquals(
			unwrapCancelledOr(held, FALLBACK),
			CANCELLED,
			"unwrapCancelledOr should give a Cancelled event's own value",
		);

		assertStrictEquals(
			unwrapCancelledOr(other, FALLBACK),
			FALLBACK,
			"unwrapCancelledOr should fall back on another kind",
		);

		assertEquals(
			unwrapCancelledOrElse(held, () => FALLBACK),
			CANCELLED,
			"unwrapCancelledOrElse should give a Cancelled event's own value",
		);

		assertStrictEquals(
			unwrapCancelledOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the event itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapCancelledOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the event and what it names", () => {
	// Given: a StepStarted event
	const event = StepStarted(STEP_STARTED);

	// When: it is unwrapped as a Started event
	const thrown = assertThrows(
		() => unwrapStarted(event),
		Panic,
		"JobEvent unwrapStarted failed!",
		"unwrapStarted on a StepStarted event should panic",
	);

	// Then: the panic is named after enum's code, and its cause is that issue
	assertEquals(
		thrown.name,
		"Panic (enum/UnexpectedVariant)",
		"the panic should be named after the issue's code",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		message(cause),
		"Expected Started, found StepStarted.",
		"the issue's message should name the kind expected and the kind found",
	);

	assertEquals(
		value(cause),
		{ expected: ["Started"], actual: event, cause: STEP_STARTED },
		"the issue should hold the kind expected, the event, and what it names as the cause",
	);
});
