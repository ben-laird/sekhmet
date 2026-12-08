/**
 * `map` and `inspect` on an `Outcome`'s `Ok` value, which pass a
 * `Panicked` through untouched.
 */

import { assertEquals, assertStrictEquals } from "@std/assert";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/transform.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 2;

/** The payload {@linkcode bug} holds. */
const PAYLOAD = "p";

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number> = Ok(VALUE);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number> = Panicked(PAYLOAD);

Deno.test("map() maps Ok and passes Panicked through", () => {
	// Given: an Outcome of each variant, and a counting mapping
	let calls = 0;
	const double = (n: number): number => {
		calls++;
		return n * 2;
	};

	// When: mapping each
	const subject = [ok, bug].map((o) => TestSubject.map(o, double));

	// Then: only Ok is mapped
	assertEquals(
		subject,
		[Ok(VALUE * 2), Panicked(PAYLOAD)],
		"map() should map Ok and pass Panicked through",
	);

	assertEquals(calls, 1, "the mapping should run only for Ok");
});

Deno.test("inspect() sees only an Ok and returns self", () => {
	// Given: an Outcome of each variant
	const seen: number[] = [];

	// When: inspecting each
	const returned = [ok, bug].map((o) => {
		return TestSubject.inspect(o, (n) => seen.push(n));
	});

	// Then: only the Ok's value was seen, and each Outcome came back itself
	assertEquals(seen, [VALUE], "inspect() should see only the Ok's value");

	assertStrictEquals(returned[0], ok, "inspect() should return the Ok itself");

	assertStrictEquals(
		returned[1],
		bug,
		"inspect() should return the Panicked itself",
	);
});
