import {
	closedOr,
	closedOrElse,
	expectClosed,
	expectOpen,
	FailedClosed,
	FailedOpen,
	type FailureMode,
	openOr,
	openOrElse,
	unwrapClosed,
	unwrapOpen,
} from "@sekhmet/enum/failure-mode/mini";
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
	const opens = [openOr(open, OPEN_FALLBACK), openOr(closed, OPEN_FALLBACK)];
	const openElses = [openOrElse(closed, (status) => `blocked ${status}`)];
	const closes = [closedOr(closed, 0), closedOr(open, 0)];
	const closeElses = [closedOrElse(open, (details) => details.length)];

	// Then: the details on their side, the fallback on the other
	assertEquals(
		opens,
		[OPEN_DETAILS, OPEN_FALLBACK],
		"openOr should read open details, and fall back on a FailedClosed",
	);

	assertEquals(
		openElses,
		[`blocked ${STATUS}`],
		"openOrElse should compute the fallback from the closed details",
	);

	assertEquals(
		closes,
		[STATUS, 0],
		"closedOr should read closed details, and fall back on a FailedOpen",
	);

	assertEquals(
		closeElses,
		[OPEN_DETAILS.length],
		"closedOrElse should compute the fallback from the open details",
	);
});

Deno.test("expect and unwrap return their side and panic on the other", () => {
	// Given: one failure mode of each kind
	/** The details {@linkcode open} carries. */
	const OPEN_DETAILS = "cache";

	/** The status {@linkcode closed} carries. */
	const STATUS = 503;

	/** The message `expectOpen` panics with on a FailedClosed. */
	const EXPECT_OPEN = "should be open";

	/** The message `expectClosed` panics with on a FailedOpen. */
	const EXPECT_CLOSED = "should be closed";

	// When / Then: each side reads its own details
	assertEquals(
		expectOpen(open, EXPECT_OPEN),
		OPEN_DETAILS,
		"expectOpen should read a FailedOpen's details",
	);

	assertEquals(
		unwrapOpen(open),
		OPEN_DETAILS,
		"unwrapOpen should read a FailedOpen's details",
	);

	assertEquals(
		expectClosed(closed, EXPECT_CLOSED),
		STATUS,
		"expectClosed should read a FailedClosed's details",
	);

	assertEquals(
		unwrapClosed(closed),
		STATUS,
		"unwrapClosed should read a FailedClosed's details",
	);

	// Then: reading the other side panics
	assertThrows(
		() => expectOpen(closed, EXPECT_OPEN),
		Error,
		EXPECT_OPEN,
		"expectOpen on a FailedClosed should panic with the given message",
	);

	assertThrows(
		() => unwrapOpen(closed),
		Error,
		"FailureMode unwrapOpen failed!",
		"unwrapOpen on a FailedClosed should panic",
	);

	assertThrows(
		() => expectClosed(open, EXPECT_CLOSED),
		Error,
		EXPECT_CLOSED,
		"expectClosed on a FailedOpen should panic with the given message",
	);

	assertThrows(
		() => unwrapClosed(open),
		Error,
		"FailureMode unwrapClosed failed!",
		"unwrapClosed on a FailedOpen should panic",
	);
});
