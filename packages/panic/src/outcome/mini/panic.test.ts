/**
 * The panic channel of an `Outcome`: mapping, inspecting and reading a
 * `Panicked` payload, `recover` turning it into a `T`, and `resume`
 * rethrowing it.
 */

import * as option from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini/core";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/panic.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 1;

/** The payload {@linkcode bug} holds. */
const PAYLOAD = 404;

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number> = Ok(VALUE);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number> = Panicked(PAYLOAD);

Deno.test("mapPanicked() maps Panicked and passes Ok through", () => {
	// Given: an Outcome of each variant

	// When: mapping each payload
	const subject = [ok, bug].map((o) => {
		return TestSubject.mapPanicked(o, (p) => `payload ${String(p)}`);
	});

	// Then: only the panic is mapped
	assertEquals(
		subject,
		[Ok(VALUE), Panicked(`payload ${PAYLOAD}`)],
		"mapPanicked() should map only the panic's payload",
	);
	assertType<IsExact<(typeof subject)[number], Outcome<number, string>>>(true);
});

Deno.test("inspectPanicked() sees only a panic and returns self", () => {
	// Given: an Outcome of each variant
	const seen: unknown[] = [];

	// When: inspecting each payload
	const returned = [ok, bug].map((o) => {
		return TestSubject.inspectPanicked(o, (p) => seen.push(p));
	});

	// Then: only the panic was seen, and each Outcome came back itself
	assertEquals(
		seen,
		[PAYLOAD],
		"inspectPanicked() should see only the panic's payload",
	);

	assertStrictEquals(
		returned[1],
		bug,
		"inspectPanicked() should return the Panicked itself",
	);
});

Deno.test("panicked() is Some of a panic's payload and None otherwise", () => {
	// Given: an Outcome of each variant

	// When: converting each
	const fromOk = TestSubject.panicked(ok);
	const fromPanic = TestSubject.panicked(bug);

	// Then: only the panic is Some
	assertEquals(
		option.isNone(fromOk),
		true,
		"panicked() of an Ok should be None",
	);

	assertEquals(
		option.unwrap(fromPanic),
		PAYLOAD,
		"panicked() of a Panicked should be Some of its payload",
	);
});

Deno.test("unwrapPanicked() and expectPanicked() return a payload or throw", () => {
	// Given: a panic and an Ok
	/** The message expectPanicked() throws with. */
	const EXPECTATION = "should have thrown";

	// When: unwrapping the payload of each
	const payload = TestSubject.unwrapPanicked(bug);
	const expected = TestSubject.expectPanicked(bug, EXPECTATION);

	// Then: the panic yields its payload, and the Ok throws
	assertEquals(
		[payload, expected],
		[PAYLOAD, PAYLOAD],
		"unwrapPanicked() and expectPanicked() should give a panic's payload",
	);

	assertThrows(
		() => TestSubject.unwrapPanicked(ok),
		Error,
		"Outcome unwrap failed!",
		"unwrapPanicked() should throw on an Ok",
	);

	assertThrows(
		() => TestSubject.expectPanicked(ok, EXPECTATION),
		Error,
		EXPECTATION,
		"expectPanicked() should throw its message on an Ok",
	);
});

Deno.test("recover() returns the Ok value, or the handler's for a panic", () => {
	// Given: an Ok and a panic, and a counting handler
	let calls = 0;
	const handler = (p: unknown): number => {
		calls++;
		return -Number(p);
	};

	// When: recovering each
	const subject = [ok, bug].map((o) => TestSubject.recover(o, handler));

	// Then: Ok gives its value, a panic the handler's, and the handler ran once
	assertEquals(
		subject,
		[VALUE, -PAYLOAD],
		"recover() should give Ok's value and the handler's value for a panic",
	);

	assertEquals(calls, 1, "the handler should run only for the panic");
});

Deno.test("recover() of fallible work turns a panic into the handler's Result", () => {
	// Given: fallible work that returned an Err, and one that panicked
	/** The error the work returned. */
	const RETURNED = "not found";

	type Fallible = result.Result<number, string>;
	const failed: Outcome<Fallible> = Ok(result.Err(RETURNED));
	const panicked: Outcome<Fallible> = Panicked(PAYLOAD);
	const handler = (p: unknown): Fallible => result.Err(`bug: ${String(p)}`);

	// When: recovering each
	const subject = [failed, panicked].map((o) => {
		return TestSubject.recover(o, handler);
	});

	// Then: the returned Err passes through, and the panic is the handler's Err
	assertEquals(
		subject,
		[result.Err(RETURNED), result.Err(`bug: ${PAYLOAD}`)],
		"the returned Err should pass through and a panic become the handler's Result",
	);
	assertType<IsExact<(typeof subject)[number], Fallible>>(true);
});

Deno.test("resume() returns Ok's value and rethrows a payload", () => {
	// Given: an Ok, and a panic holding an Error
	const thrown = new TypeError("x is undefined");

	// When: resuming each
	const fromOk = TestSubject.resume(ok);
	const resumed = assertThrows(
		() => TestSubject.resume(Panicked(thrown)),
		"resume() should rethrow a Panicked",
	);

	// Then: Ok gives its value, and the payload is thrown unchanged
	assertEquals(fromOk, VALUE, "resume() should give Ok's value");

	assertStrictEquals(
		resumed,
		thrown,
		"resume() should throw the payload unchanged",
	);
});

Deno.test("resume() rethrows a primitive payload unchanged", () => {
	// Given: a panic holding a string, which JavaScript can throw too
	/** A primitive payload, thrown as is. */
	const PRIMITIVE = "plain string";

	const outcome: Outcome<number> = Panicked(PRIMITIVE);

	// When: resuming it
	let caught: unknown;
	try {
		TestSubject.resume(outcome);
	} catch (thrown: unknown) {
		caught = thrown;
	}

	// Then: the string itself was thrown, not wrapped in an Error
	assertStrictEquals(
		caught,
		PRIMITIVE,
		"resume() should throw a primitive payload itself, not wrapped in an Error",
	);
});
