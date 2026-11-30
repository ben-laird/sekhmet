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

	// When: each side is read with a fallback
	const opens = [openOr(open, "none"), openOr(closed, "none")];
	const openElses = [openOrElse(closed, (status) => `blocked ${status}`)];
	const closes = [closedOr(closed, 0), closedOr(open, 0)];
	const closeElses = [closedOrElse(open, (details) => details.length)];

	// Then: the details on their side, the fallback on the other
	assertEquals(opens, ["cache", "none"]);

	assertEquals(openElses, ["blocked 503"]);

	assertEquals(closes, [503, 0]);

	assertEquals(closeElses, [5]);
});

Deno.test("expect and unwrap return their side and panic on the other", () => {
	// Given: one failure mode of each kind

	// When / Then: each side reads its own details
	assertEquals(expectOpen(open, "should be open"), "cache");

	assertEquals(unwrapOpen(open), "cache");

	assertEquals(expectClosed(closed, "should be closed"), 503);

	assertEquals(unwrapClosed(closed), 503);

	// Then: reading the other side panics
	assertThrows(
		() => expectOpen(closed, "should be open"),
		Error,
		"should be open",
	);

	assertThrows(
		() => unwrapOpen(closed),
		Error,
		"FailureMode unwrapOpen failed!",
	);

	assertThrows(
		() => expectClosed(open, "should be closed"),
		Error,
		"should be closed",
	);

	assertThrows(
		() => unwrapClosed(open),
		Error,
		"FailureMode unwrapClosed failed!",
	);
});
