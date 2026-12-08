import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { closed, failed, next } from "./accessors.ts";
import { Closed, Done, Failed, Next, type Signal } from "./core.ts";

const ALL: Signal<number, string>[] = [
	Next(2),
	Done(),
	Failed("offline"),
	Closed({ by: "sender" }),
];

Deno.test("each accessor reads its own variant's payload as an Option", () => {
	// Given: one signal of each kind

	// When: every accessor reads every signal
	const values = ALL.map(next);
	const errors = ALL.map(failed);
	const closings = ALL.map(closed);

	// Then: each is Some only for its own variant
	assertEquals(
		values,
		[Some(2), None(), None(), None()],
		"next should be Some only for Next",
	);

	assertEquals(
		errors,
		[None(), None(), Some("offline"), None()],
		"failed should be Some only for Failed",
	);

	assertEquals(
		closings,
		[None(), None(), None(), Some({ by: "sender" })],
		"closed should be Some only for Closed",
	);
});
