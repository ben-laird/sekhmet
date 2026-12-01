/**
 * The `Panic` class, and `panic` and `panicWithoutCause`, which throw it: what
 * each carries, and how a typed cause is narrowed. Catching one is
 * `@sekhmet/panic`'s.
 */
import {
	assert,
	assertEquals,
	assertFalse,
	assertInstanceOf,
	assertMatch,
	assertNotEquals,
	assertThrows,
} from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { Panic, panic, panicWithoutCause } from "@/panic.ts";

Deno.test("Panic is an Error carrying the source message", () => {
	// Given: a panic source with a message
	/** The source's message, which the Panic should carry. */
	const MESSAGE = "invariant broken";

	const source = { message: MESSAGE, cause: 1 };

	// When: constructing a Panic
	const subject = new Panic(source);

	// Then: it is an Error whose message is the source message
	assertInstanceOf(subject, Error, "a Panic should be an Error");

	assertEquals(
		subject.message,
		MESSAGE,
		"a Panic's message should be its source's message",
	);
});

Deno.test("Panic exposes the typed cause", () => {
	// Given: a structured cause
	const cause = { host: "localhost", port: 5432 };

	// When: constructing a Panic with that cause
	const subject = new Panic({ message: "Connection lost", cause });

	// Then: the cause is the same object
	assertEquals(subject.cause, cause, "a Panic should carry its source's cause");
});

Deno.test("Panic name is bare 'Panic' when no name is given", async (t) => {
	await t.step("name omitted", () => {
		// Given: a source without a name

		// When: constructing a Panic
		const subject = new Panic({ message: "m", cause: null });

		// Then: the name is just "Panic"
		assertEquals(
			subject.name,
			"Panic",
			"a Panic without a name should be named just Panic",
		);
	});

	await t.step("name empty string", () => {
		// Given: a source with an empty name

		// When: constructing a Panic
		const subject = new Panic({ name: "", message: "m", cause: null });

		// Then: an empty name is treated as absent
		assertEquals(
			subject.name,
			"Panic",
			"a Panic with an empty name should be named just Panic",
		);
	});

	await t.step("name explicitly undefined", () => {
		// Given: a source with an undefined name

		// When: constructing a Panic
		const subject = new Panic({ name: undefined, message: "m", cause: null });

		// Then: the name is just "Panic"
		assertEquals(
			subject.name,
			"Panic",
			"a Panic with an undefined name should be named just Panic",
		);
	});
});

Deno.test("Panic name includes a custom name in parentheses", () => {
	// Given: a source with a category name
	const source = { name: "DatabaseError", message: "m", cause: null };

	// When: constructing a Panic
	const subject = new Panic(source);

	// Then: the name is "Panic (DatabaseError)"
	assertEquals(
		subject.name,
		"Panic (DatabaseError)",
		"a Panic's name should hold its source's name in parentheses",
	);
});

Deno.test("Panic id is a v4 UUID unique per instance", () => {
	// Given: two panics built from the same source
	/** An RFC 4122 version 4 UUID: the version nibble 4 and the variant bits 10. */
	const UUID =
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

	const source = { message: "m", cause: null };

	// When: constructing both
	const first = new Panic(source);
	const second = new Panic(source);

	// Then: each id is a UUID, and the ids differ
	assertMatch(first.id, UUID, "the first panic's id should be a v4 UUID");

	assertMatch(second.id, UUID, "the second panic's id should be a v4 UUID");

	assertNotEquals(
		first.id,
		second.id,
		"two panics from one source should have different ids",
	);
});

Deno.test("Panic timestamp records the construction time", () => {
	// Given: a frozen clock
	using time = new FakeTime(new Date("2026-01-02T03:04:05.000Z"));

	// When: constructing a Panic
	const subject = new Panic({ message: "m", cause: null });

	// Then: the timestamp is the clock's current time
	assertEquals(
		subject.timestamp.getTime(),
		time.now,
		"a Panic's timestamp should be the time it was constructed",
	);
});

Deno.test("Panic.check() narrows by the cause predicate", async (t) => {
	type Cause = { type: "network"; code: number } | { type: "disk" };
	const isNetwork = (c: Cause): c is { type: "network"; code: number } =>
		c.type === "network";

	await t.step("predicate matches", () => {
		// Given: a panic with a network cause
		/** The network cause's status code, readable once narrowed. */
		const CODE = 500;

		const cause: Cause = { type: "network", code: CODE };
		const subject = new Panic<Cause>({ message: "m", cause });

		// When: checking against the network guard
		const matched = subject.check(isNetwork);

		// Then: the check succeeds and the narrowed cause is usable
		assert(matched, "a network cause should pass the network guard");

		assertEquals(
			subject.cause.code,
			CODE,
			"the narrowed cause should expose the network code",
		);
	});

	await t.step("predicate does not match", () => {
		// Given: a panic with a disk cause
		const cause: Cause = { type: "disk" };
		const subject = new Panic<Cause>({ message: "m", cause });

		// When: checking against the network guard
		const matched = subject.check(isNetwork);

		// Then: the check fails
		assertFalse(matched, "a disk cause should fail the network guard");
	});
});

Deno.test("panic() throws a Panic with the given source", () => {
	// Given: a named source with a cause
	/** The source's message, which the thrown Panic should carry. */
	const MESSAGE = "Invalid input";

	const source = {
		name: "ValidationError",
		message: MESSAGE,
		cause: { field: "email" },
	};

	// When: calling panic()
	const thrown = assertThrows(
		() => panic(source),
		Panic,
		MESSAGE,
		"panic() should throw a Panic with the source's message",
	);

	// Then: the thrown Panic carries the name and cause
	assertEquals(
		thrown.name,
		"Panic (ValidationError)",
		"the thrown Panic should be named after its source",
	);

	assertEquals(
		thrown.cause,
		{ field: "email" },
		"the thrown Panic should carry its source's cause",
	);
});

Deno.test("panicWithoutCause() throws a Panic whose cause is null", () => {
	// Given: a source without a cause
	/** The source's message, which the thrown Panic should carry. */
	const MESSAGE = "Unexpected state reached";

	const source = { message: MESSAGE };

	// When: calling panicWithoutCause()
	const thrown = assertThrows(
		() => panicWithoutCause(source),
		Panic,
		MESSAGE,
		"panicWithoutCause() should throw a Panic with the source's message",
	);

	// Then: the cause is null
	assertEquals(
		thrown.cause,
		null,
		"a Panic thrown without a cause should have a null cause",
	);
});
