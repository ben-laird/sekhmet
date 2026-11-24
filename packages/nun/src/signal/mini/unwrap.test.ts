import { Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { Closed, Done, Failed, Next } from "./core.ts";
import {
	expectFailed,
	expectNext,
	unwrapFailed,
	unwrapNext,
	unwrapNextOr,
	unwrapNextOrElse,
} from "./unwrap.ts";

Deno.test("the Next unwraps take the value, or fall back on a terminal", () => {
	// Given: a value and a terminal
	const value = Next(1);
	const done = Done<number>();

	// When: each is unwrapped
	// Then: the value comes out, and a terminal gives the fallback
	assertEquals(unwrapNext(value), 1);
	assertEquals(expectNext(value, "a value"), 1);
	assertEquals(unwrapNextOr(done, 0), 0);
	assertEquals(
		unwrapNextOrElse(done, () => -1),
		-1,
	);
	assertEquals(
		unwrapNextOrElse(value, () => -1),
		1,
	);
});

Deno.test("unwrapping the wrong variant panics", () => {
	// Given: a terminal and a value
	const closed = Closed<number>({ by: "sender" });

	// When: each is unwrapped as the other
	const nextPanic = assertThrows(
		() => expectNext(closed, "wanted a value"),
		Panic,
		"wanted a value",
	);
	const failedPanic = assertThrows(() => unwrapFailed(Next(1)), Panic);

	// Then: both are panics, carrying their messages
	assertEquals(nextPanic.message, "wanted a value");
	assertEquals(failedPanic.message, "Signal unwrapFailed failed!");
});

Deno.test("the Failed unwraps take the error", () => {
	// Given: a failed signal
	const signal = Failed("offline");

	// When: its error is unwrapped
	// Then: it is the error the producer failed with
	assertEquals(unwrapFailed(signal), "offline");
	assertEquals(expectFailed(signal, "an error"), "offline");
});
