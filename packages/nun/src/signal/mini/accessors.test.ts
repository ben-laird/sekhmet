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
	assertEquals(values, [Some(2), None(), None(), None()]);
	assertEquals(errors, [None(), None(), Some("offline"), None()]);
	assertEquals(closings, [None(), None(), None(), Some({ by: "sender" })]);
});
