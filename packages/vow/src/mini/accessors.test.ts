import { None, Some } from "@sekhmet/enum/option/mini";
import { expectReady, Pending, Ready } from "@sekhmet/enum/poll/mini";
import { assertEquals } from "@std/assert";
import { poll, value } from "@/src/mini/accessors.ts";
import type { Vow } from "@/src/mini/core.ts";
import { andThen, map, resolved, vowWithResolver } from "@/src/mini/impl.ts";

Deno.test("value() of a resolved vow is Some of its value", () => {
	// Given: a resolved vow
	/** The record the vow resolves with. */
	const RECORD = { id: 1 };

	const vow = resolved(RECORD);

	// When: reading it
	const read = value(vow);

	// Then: it is Some of the value
	assertEquals(read, Some(RECORD), "a resolved vow should read as Some");
});

Deno.test("value() of a pending vow is None until it resolves", () => {
	// Given: a deferred vow
	/** The value the vow is resolved with. */
	const DONE = "done";

	const { vow, resolve } = vowWithResolver<string>();

	// When: reading it before and after resolving
	const before = value(vow);
	resolve(DONE);
	const after = value(vow);

	// Then: None while pending, then Some of the value
	assertEquals(before, None(), "a pending vow should have no value yet");

	assertEquals(
		after,
		Some(DONE),
		"once resolved, the vow should read its value as Some",
	);
});

Deno.test("value() reads a synchronous chain without awaiting", () => {
	// Given: a chain whose every step is already resolved
	/** The value the chain starts from. */
	const START = 2;

	/** What the chain's last step multiplies by. */
	const FACTOR = 10;

	const chain = andThen(resolved(START), (n) => {
		return map(resolved(n), (m) => m * FACTOR);
	});

	// When: reading the end of the chain
	const read = value(chain);

	// Then: the value is there at once
	assertEquals(
		read,
		Some(START * FACTOR),
		"a chain of resolved vows should have its value without awaiting",
	);
});

Deno.test("value() of a widened vow reads the narrower value", () => {
	// Given: a vow of a literal type, widened through covariance
	/** The literal the vow resolves with. */
	const LITERAL = "a";

	const vow: Vow<string> = resolved<"a" | "b">(LITERAL);

	// When: reading it
	const read = value(vow);

	// Then: it is Some of the literal
	assertEquals(
		read,
		Some(LITERAL),
		"widening a vow's type should not change the value it reads",
	);
});

Deno.test("poll() of a resolved vow is Ready with its value", () => {
	// Given: a resolved vow
	/** The record the vow resolves with. */
	const RECORD = { id: 1 };

	const vow = resolved(RECORD);

	// When: polling it
	const read = poll(vow);

	// Then: it is Ready with the value
	assertEquals(
		read,
		Ready(RECORD),
		"a resolved vow should poll as Ready with its value",
	);
});

Deno.test("poll() of a pending vow is Pending until it resolves", () => {
	// Given: a deferred vow
	/** The value the vow is resolved with. */
	const DONE = "done";

	const { vow, resolve } = vowWithResolver<string>();

	// When: polling it before and after resolving
	const before = poll(vow);
	resolve(DONE);
	const after = poll(vow);

	// Then: Pending while pending, then Ready with the value
	assertEquals(before, Pending(), "a pending vow should poll as Pending");

	assertEquals(
		after,
		Ready(DONE),
		"once resolved, the vow should poll as Ready with its value",
	);
});

Deno.test("poll() of a synchronous chain unwraps with expectReady", () => {
	// Given: a chain whose every step is already resolved
	/** The value the chain starts from. */
	const START = 2;

	/** What the chain's last step multiplies by. */
	const FACTOR = 10;

	const chain = andThen(resolved(START), (n) => {
		return map(resolved(n), (m) => m * FACTOR);
	});

	// When: polling the end of the chain and expecting it ready
	const read = expectReady(poll(chain), "a synchronous chain is ready");

	// Then: the value is there at once
	assertEquals(
		read,
		START * FACTOR,
		"expectReady should unwrap a synchronous chain's value",
	);
});

Deno.test("poll() agrees with value() in every state", () => {
	// Given: a vow read while pending and again once resolved
	/** The value the vow is resolved with. */
	const VALUE = 7;

	const { vow, resolve } = vowWithResolver<number>();

	// When: reading it both ways in each state
	const pendingReads = [poll(vow), value(vow)];
	resolve(VALUE);
	const resolvedReads = [poll(vow), value(vow)];

	// Then: Pending pairs with None, and Ready(v) with Some(v)
	assertEquals(
		pendingReads,
		[Pending(), None()],
		"a pending vow should poll Pending and read None",
	);

	assertEquals(
		resolvedReads,
		[Ready(VALUE), Some(VALUE)],
		"a resolved vow should poll Ready and read Some of the same value",
	);
});
