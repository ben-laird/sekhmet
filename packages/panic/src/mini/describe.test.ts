/**
 * `describeThrown`: any value, described as text, without ever throwing. An
 * error-like object reads as its name and message, any other object as its
 * tag, and a primitive as its string; a value whose reads throw still gives
 * text.
 */
import { assertEquals } from "@std/assert";
import { describeThrown } from "@/src/mini/describe.ts";

/** The text for an object nothing can be read from. */
const UNREADABLE = "an unreadable object";

/** Throws, standing in for a hostile trap, getter or method. */
function hostile(): never {
	throw new Error("hostile read");
}

Deno.test("describeThrown() reads an error as its name and message", () => {
	// Given: an error and an error-like plain object
	const error = new TypeError("boom");
	const errorLike = { name: "ConfigError", message: "no port" };

	// When: describing each
	const described = [describeThrown(error), describeThrown(errorLike)];

	// Then: each reads as `name: message`

	assertEquals(
		described,
		["TypeError: boom", "ConfigError: no port"],
		"an error-like value should read as its name and message",
	);
});

Deno.test("describeThrown() reads a primitive as its string", () => {
	// Given: one primitive of each kind
	const primitives: readonly unknown[] = [
		"boom",
		"",
		42,
		10n,
		true,
		null,
		undefined,
		Symbol("port"),
	];

	// When: describing each
	const described = primitives.map(describeThrown);

	// Then: each reads as String(value), and the empty string is named

	assertEquals(
		described,
		[
			"boom",
			"an empty string",
			"42",
			"10",
			"true",
			"null",
			"undefined",
			"Symbol(port)",
		],
		"a primitive should read as its string, a Symbol included",
	);
});

Deno.test("describeThrown() reads any other object as its tag, never calling toString", () => {
	// Given: an object whose toString and valueOf throw, and one with a null prototype
	const throwingToString = { toString: hostile, valueOf: hostile };
	const nullPrototype = Object.create(null);

	// When: describing each
	const described = [
		describeThrown(throwingToString),
		describeThrown(nullPrototype),
	];

	// Then: each reads as its tag

	assertEquals(
		described,
		["[object Object]", "[object Object]"],
		"an object with no message should read as its tag",
	);
});

Deno.test("describeThrown() survives reads that throw", async (t) => {
	await t.step("a Proxy whose every trap throws", () => {
		// Given: a Proxy whose get trap throws
		const proxy = new Proxy({}, { get: hostile, has: hostile });

		// When: describing it
		const described = describeThrown(proxy);

		// Then: it reads as unreadable, with no throw

		assertEquals(
			described,
			UNREADABLE,
			"a Proxy whose traps throw should read as unreadable",
		);
	});

	await t.step("a revoked Proxy", () => {
		// Given: a revoked Proxy, whose every operation throws
		const { proxy, revoke } = Proxy.revocable({}, {});
		revoke();

		// When: describing it
		const described = describeThrown(proxy);

		// Then: it reads as unreadable, with no throw

		assertEquals(
			described,
			UNREADABLE,
			"a revoked Proxy should read as unreadable",
		);
	});

	await t.step("an error whose name getter throws", () => {
		// Given: an error-like object whose name getter throws
		const errorLike = {
			message: "boom",
			get name(): string {
				return hostile();
			},
		};

		// When: describing it
		const described = describeThrown(errorLike);

		// Then: it reads as its message alone

		assertEquals(described, "boom", "an unreadable name should be left out");
	});

	await t.step("an object whose message getter and tag throw", () => {
		// Given: an object whose message and Symbol.toStringTag getters throw
		const hostileObject = {
			get message(): string {
				return hostile();
			},
			get [Symbol.toStringTag](): string {
				return hostile();
			},
		};

		// When: describing it
		const described = describeThrown(hostileObject);

		// Then: it reads as unreadable, with no throw

		assertEquals(
			described,
			UNREADABLE,
			"an object whose every read throws should read as unreadable",
		);
	});
});
