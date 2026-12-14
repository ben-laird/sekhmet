/**
 * `through`: hands a receiver to a function and returns what it returns, so
 * an operator of your own joins a chain.
 */

import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { channel } from "./channel.ts";
import { through } from "./through.ts";

Deno.test("through hands the receiver to a function and returns its result", () => {
	// Given: a receiver and a function of it
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: through passes the receiver to it
	const result = through(receiver, (self) => self === receiver);

	// Then: the function got the receiver itself
	assertEquals(
		result,
		true,
		"through should hand the receiver itself to its function",
	);
});
