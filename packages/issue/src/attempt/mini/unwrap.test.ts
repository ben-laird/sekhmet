import { Panic } from "@sekhmet/panic/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "./core.ts";
import {
	expect,
	expectFailed,
	unwrap,
	unwrapFailed,
	unwrapOr,
	unwrapOrElse,
} from "./unwrap.ts";

Deno.test("expect() and unwrap() return the residue of a handled attempt", () => {
	// Given: both handled variants
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The message expect would panic with. */
	const EXPECTATION = "must be handled";

	const already: Attempt<number, string> = AlreadyHandled(EARLIER);
	const handled: Attempt<number, string> = Handled(REPAIRED);

	// When: unwrapping them

	// Then: each gives its residue
	assertEquals(
		expect(already, EXPECTATION),
		EARLIER,
		"expect should give an AlreadyHandled attempt's residue",
	);

	assertEquals(
		expect(handled, EXPECTATION),
		REPAIRED,
		"expect should give a Handled attempt's residue",
	);

	assertEquals(
		unwrap(already),
		EARLIER,
		"unwrap should give an AlreadyHandled attempt's residue",
	);

	assertEquals(
		unwrap(handled),
		REPAIRED,
		"unwrap should give a Handled attempt's residue",
	);
});

Deno.test("expect() panics with its message on Failed, with the attempt as cause", () => {
	// Given: a failed attempt
	/** The message expect panics with. */
	const EXPECTATION = "must be handled";

	const failed: Attempt<number, string> = Failed("offline");

	// When: expecting a residue
	const thrown = assertThrows(
		() => expect(failed, EXPECTATION),
		Panic,
		EXPECTATION,
		"expect should panic with its message on a Failed attempt",
	);

	// Then: the panic carries the attempt
	assertStrictEquals(
		thrown.cause,
		failed,
		"expect's panic should carry the attempt as its cause",
	);
});

Deno.test("unwrap() panics with a fixed message on Failed", () => {
	// Given: a failed attempt
	const failed: Attempt<number, string> = Failed("offline");

	// When: unwrapping it

	// Then: it panics
	assertThrows(
		() => unwrap(failed),
		Panic,
		"Attempt unwrap failed!",
		"unwrap should panic with its fixed message on a Failed attempt",
	);
});

Deno.test("unwrapOr() and unwrapOrElse() fall back only on Failed", () => {
	// Given: a handled and a failed attempt
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The error the failed recovery reported; its length is the computed fallback. */
	const OFFLINE = "offline";

	/** The residue to fall back to. */
	const FALLBACK = 0;

	const already: Attempt<number, string> = AlreadyHandled(EARLIER);
	const handled: Attempt<number, string> = Handled(REPAIRED);
	const failed: Attempt<number, string> = Failed(OFFLINE);

	// When: unwrapping with fallbacks

	// Then: the residue wins, and the fallback stands in for a failure
	assertEquals(
		unwrapOr(already, FALLBACK),
		EARLIER,
		"unwrapOr should give an AlreadyHandled attempt's residue",
	);

	assertEquals(
		unwrapOr(handled, FALLBACK),
		REPAIRED,
		"unwrapOr should give a Handled attempt's residue",
	);

	assertEquals(
		unwrapOr(failed, FALLBACK),
		FALLBACK,
		"unwrapOr should give the fallback for a Failed attempt",
	);

	assertEquals(
		unwrapOrElse(already, (e) => e.length),
		EARLIER,
		"unwrapOrElse should give an AlreadyHandled attempt's residue",
	);

	assertEquals(
		unwrapOrElse(handled, (e) => e.length),
		REPAIRED,
		"unwrapOrElse should give a Handled attempt's residue",
	);

	assertEquals(
		unwrapOrElse(failed, (e) => e.length),
		OFFLINE.length,
		"unwrapOrElse should compute the fallback from a Failed attempt's error",
	);
});

Deno.test("expectFailed() and unwrapFailed() return a failed attempt's error", () => {
	// Given: a failed attempt
	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const failed: Attempt<number, string> = Failed(OFFLINE);

	// When: unwrapping its error

	// Then: it is the recovery's error
	assertEquals(
		expectFailed(failed, "must fail"),
		OFFLINE,
		"expectFailed should give a Failed attempt's error",
	);

	assertEquals(
		unwrapFailed(failed),
		OFFLINE,
		"unwrapFailed should give a Failed attempt's error",
	);
});

Deno.test("expectFailed() and unwrapFailed() panic on either handled variant", () => {
	// Given: both handled variants
	/** The message expectFailed panics with. */
	const EXPECTATION = "must fail";

	const attempts: Attempt<number, string>[] = [AlreadyHandled(1), Handled(2)];
	for (const attempt of attempts) {
		// When: unwrapping an error
		const thrown = assertThrows(
			() => expectFailed(attempt, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectFailed should panic with its message on a handled attempt",
		);

		// Then: they panic, carrying the attempt
		assertStrictEquals(
			thrown.cause,
			attempt,
			"expectFailed's panic should carry the attempt as its cause",
		);

		assertThrows(
			() => unwrapFailed(attempt),
			Panic,
			"Attempt unwrap failed!",
			"unwrapFailed should panic with its fixed message on a handled attempt",
		);
	}
});

Deno.test("every unwrap resumes a Panicked attempt's payload", () => {
	// Given: a panicked attempt
	/** A fallback residue, never used, since a panic is resumed instead. */
	const FALLBACK = 80;

	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);

	// When: each unwrap is called on it
	const calls = [
		() => expect(broken, "should have been handled"),
		() => unwrap(broken),
		() => unwrapOr(broken, FALLBACK),
		() => unwrapOrElse(broken, () => FALLBACK),
		() => expectFailed(broken, "should have failed"),
		() => unwrapFailed(broken),
	];

	// Then: each throws the payload itself again, not a new Panic
	for (const call of calls) {
		assertStrictEquals(
			assertThrows(call, "each unwrap should throw on a Panicked attempt"),
			bug,
			"each unwrap should resume the payload itself, not a new Panic",
		);
	}
});
