import { code } from "@sekhmet/issue/issue/mini/accessors";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/panic/mini";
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
	assertEquals(unwrapNext(value), 1, "unwrapNext should take the value");

	assertEquals(
		expectNext(value, "a value"),
		1,
		"expectNext should take the value",
	);

	assertEquals(
		unwrapNextOr(done, 0),
		0,
		"unwrapNextOr should fall back on a terminal",
	);

	assertEquals(
		unwrapNextOrElse(done, () => -1),
		-1,
		"unwrapNextOrElse should compute the fallback for a terminal",
	);

	assertEquals(
		unwrapNextOrElse(value, () => -1),
		1,
		"unwrapNextOrElse should take the value of a Next",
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
		"expectNext on a terminal should panic with its message",
	);
	const failedPanic = assertThrows(
		() => unwrapFailed(Next(1)),
		Panic,
		"Signal unwrapFailed failed!",
		"unwrapFailed on a Next should panic",
	);

	// Then: both are panics caused by enum's unexpected-variant issue,
	// carrying their messages
	assertEquals(
		[nextPanic, failedPanic].map((panic) => {
			const cause = readIssue(panic.cause);
			return cause && code(cause);
		}),
		["enum/UnexpectedVariant", "enum/UnexpectedVariant"],
		"a failed unwrap should be caused by an enum/UnexpectedVariant issue",
	);

	assertEquals(
		nextPanic.message,
		"wanted a value",
		"the panic should carry expectNext's message",
	);

	assertEquals(
		failedPanic.message,
		"Signal unwrapFailed failed!",
		"the panic should carry unwrapFailed's default message",
	);
});

Deno.test("the Failed unwraps take the error", () => {
	// Given: a failed signal
	const signal = Failed("offline");

	// When: its error is unwrapped

	// Then: it is the error the producer failed with
	assertEquals(
		unwrapFailed(signal),
		"offline",
		"unwrapFailed should take the error",
	);

	assertEquals(
		expectFailed(signal, "an error"),
		"offline",
		"expectFailed should take the error",
	);
});
