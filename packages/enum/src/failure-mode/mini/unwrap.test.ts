import {
	expectFailedClosed,
	expectFailedOpen,
	FailedClosed,
	FailedOpen,
	type FailureMode,
	failedClosedOr,
	failedClosedOrElse,
	failedOpenOr,
	failedOpenOrElse,
	unwrapFailedClosed,
	unwrapFailedOpen,
} from "@sekhmet/enum/failure-mode/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assertEquals, assertThrows } from "@std/assert";

const open: FailureMode<string, number> = FailedOpen("cache");
const closed: FailureMode<string, number> = FailedClosed(503);

Deno.test("the …Or forms fall back on the other side", () => {
	// Given: one failure mode of each kind
	/** The details {@linkcode open} carries. */
	const OPEN_DETAILS = "cache";

	/** The status {@linkcode closed} carries. */
	const STATUS = 503;

	/** The fallback for reading the open side of a FailedClosed. */
	const OPEN_FALLBACK = "none";

	// When: each side is read with a fallback
	const opens = [
		failedOpenOr(open, OPEN_FALLBACK),
		failedOpenOr(closed, OPEN_FALLBACK),
	];
	const openElses = [failedOpenOrElse(closed, (status) => `blocked ${status}`)];
	const closes = [failedClosedOr(closed, 0), failedClosedOr(open, 0)];
	const closeElses = [failedClosedOrElse(open, (details) => details.length)];

	// Then: the details on their side, the fallback on the other
	assertEquals(
		opens,
		[OPEN_DETAILS, OPEN_FALLBACK],
		"failedOpenOr should read open details, and fall back on a FailedClosed",
	);

	assertEquals(
		openElses,
		[`blocked ${STATUS}`],
		"failedOpenOrElse should compute the fallback from the closed details",
	);

	assertEquals(
		closes,
		[STATUS, 0],
		"failedClosedOr should read closed details, and fall back on a FailedOpen",
	);

	assertEquals(
		closeElses,
		[OPEN_DETAILS.length],
		"failedClosedOrElse should compute the fallback from the open details",
	);
});

Deno.test("expect and unwrap return their side and panic on the other", () => {
	// Given: one failure mode of each kind
	/** The details {@linkcode open} carries. */
	const OPEN_DETAILS = "cache";

	/** The status {@linkcode closed} carries. */
	const STATUS = 503;

	/** The message `expectFailedOpen` panics with on a FailedClosed. */
	const EXPECT_OPEN = "should be open";

	/** The message `expectFailedClosed` panics with on a FailedOpen. */
	const EXPECT_CLOSED = "should be closed";

	// When / Then: each side reads its own details
	assertEquals(
		expectFailedOpen(open, EXPECT_OPEN),
		OPEN_DETAILS,
		"expectFailedOpen should read a FailedOpen's details",
	);

	assertEquals(
		unwrapFailedOpen(open),
		OPEN_DETAILS,
		"unwrapFailedOpen should read a FailedOpen's details",
	);

	assertEquals(
		expectFailedClosed(closed, EXPECT_CLOSED),
		STATUS,
		"expectFailedClosed should read a FailedClosed's details",
	);

	assertEquals(
		unwrapFailedClosed(closed),
		STATUS,
		"unwrapFailedClosed should read a FailedClosed's details",
	);

	// Then: reading the other side panics
	assertThrows(
		() => expectFailedOpen(closed, EXPECT_OPEN),
		Panic,
		EXPECT_OPEN,
		"expectFailedOpen on a FailedClosed should panic with the given message",
	);

	assertThrows(
		() => unwrapFailedOpen(closed),
		Panic,
		"FailureMode unwrapFailedOpen failed!",
		"unwrapFailedOpen on a FailedClosed should panic",
	);

	assertThrows(
		() => expectFailedClosed(open, EXPECT_CLOSED),
		Panic,
		EXPECT_CLOSED,
		"expectFailedClosed on a FailedOpen should panic with the given message",
	);

	assertThrows(
		() => unwrapFailedClosed(open),
		Panic,
		"FailureMode unwrapFailedClosed failed!",
		"unwrapFailedClosed on a FailedOpen should panic",
	);
});
