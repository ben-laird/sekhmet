import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import { Err, Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import * as TestSubject from "@/src/outcome/mini/transform.ts";

/** The value {@linkcode ok} holds. */
const VALUE = 2;

/** The error {@linkcode failed} holds. */
const ERROR = "e";

/** The payload {@linkcode bug} holds. */
const PAYLOAD = "p";

/** An Ok of {@linkcode VALUE}. */
const ok: Outcome<number, string> = Ok(VALUE);

/** An Err of {@linkcode ERROR}. */
const failed: Outcome<number, string> = Err(ERROR);

/** A Panicked of {@linkcode PAYLOAD}. */
const bug: Outcome<number, string> = Panicked(PAYLOAD);

Deno.test("map() maps Ok and passes Err and Panicked through", () => {
	// Given: an Outcome of each variant, and a counting mapping
	let calls = 0;
	const double = (n: number): number => {
		calls++;
		return n * 2;
	};

	// When: mapping each
	const subject = [ok, failed, bug].map((o) => TestSubject.map(o, double));

	// Then: only Ok is mapped
	assertEquals(
		subject,
		[Ok(VALUE * 2), Err(ERROR), Panicked(PAYLOAD)],
		"map() should map Ok and pass Err and Panicked through",
	);

	assertEquals(calls, 1, "the mapping should run only for Ok");
});

Deno.test("mapErr() maps Err and passes Ok and Panicked through", () => {
	// Given: an Outcome of each variant

	// When: mapping each error
	const subject = [ok, failed, bug].map((o) => {
		return TestSubject.mapErr(o, (e) => e.toUpperCase());
	});

	// Then: only Err is mapped; a panic is never an expected error
	assertEquals(
		subject,
		[Ok(VALUE), Err(ERROR.toUpperCase()), Panicked(PAYLOAD)],
		"mapErr() should map Err and pass Ok and Panicked through",
	);
});

Deno.test("mapOr() maps Ok, falls back on Err and resumes Panicked", () => {
	// Given: options with a fallback, and a panic holding an Error
	/** What mapOr() gives for an Err. */
	const FALLBACK = 0;

	/** The factor the mapping multiplies Ok's value by. */
	const FACTOR = 10;

	const options = { fallback: FALLBACK, mapping: (n: number) => n * FACTOR };
	const thrown = new RangeError("too big");

	// When: mapping each
	const mapped = TestSubject.mapOr(ok, options);
	const fallback = TestSubject.mapOr(failed, options);

	// Then: Ok maps, Err falls back, and the panic's payload is thrown unchanged
	assertEquals(
		[mapped, fallback],
		[VALUE * FACTOR, FALLBACK],
		"mapOr() should map Ok and fall back on Err",
	);
	const resumed = assertThrows(() => {
		return TestSubject.mapOr(Panicked(thrown), options);
	}, "mapOr() should resume a Panicked");

	assertStrictEquals(
		resumed,
		thrown,
		"mapOr() should throw the panic's payload unchanged",
	);
});

Deno.test("mapOrElse() handles Ok and Err and resumes Panicked", () => {
	// Given: handlers for both expected channels
	const handlers = {
		onOk: (n: number) => `ok ${n}`,
		onErr: (e: string) => `err ${e}`,
	};

	// When: mapping each expected variant
	const subject = [ok, failed].map((o) => TestSubject.mapOrElse(o, handlers));

	// Then: each goes to its handler, and a panic is thrown again
	assertEquals(
		subject,
		[`ok ${VALUE}`, `err ${ERROR}`],
		"mapOrElse() should send Ok and Err each to its own handler",
	);

	assertThrows(
		() => TestSubject.mapOrElse(bug, handlers),
		"mapOrElse() should resume a Panicked",
	);
});

Deno.test("inspect(), inspectErr() see only their own channel and return self", () => {
	// Given: an Outcome of each variant
	const seen: string[] = [];

	// When: inspecting each on both channels
	const returned = [ok, failed, bug].flatMap((o) => {
		return [
			TestSubject.inspect(o, (n) => seen.push(`ok ${n}`)),
			TestSubject.inspectErr(o, (e) => seen.push(`err ${e}`)),
		];
	});

	// Then: each inspector ran once, never for the panic, and self came back
	assertEquals(
		seen,
		[`ok ${VALUE}`, `err ${ERROR}`],
		"each inspector should see only its own channel, and neither the panic",
	);

	assertStrictEquals(returned[0], ok, "inspect() should return the Ok itself");

	assertStrictEquals(
		returned[3],
		failed,
		"inspectErr() should return the Err itself",
	);

	assertStrictEquals(
		returned[5],
		bug,
		"inspectErr() should return the Panicked itself",
	);
});
