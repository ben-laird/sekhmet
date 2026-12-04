import { code, message, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import {
	assert,
	assertEquals,
	assertThrows,
	unreachable as assertUnreachable,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Enum, type Split } from "./core.ts";
import * as TestSubject from "./eliminate.ts";

// Given (dog-food code)
interface BirthdayGreeting {
	name: string;
	age: number;
}

type GreetingKinds = Split<{
	Formal: [name: string];
	Informal: [name: string];
	HappyBirthday: [greeting: BirthdayGreeting];
}>;

class Greeting extends Enum<GreetingKinds> {}

/** A two-state enum whose `Off` variant holds no payload. */
class Switch extends Enum<Split<{ On: [level: number]; Off: [] }>> {}

Deno.test("eliminate() eliminates a possible variant", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("narrows variant when it matches second arg", () => {
		// When/Then: eliminate() narrows variant when it matches second arg
		if (TestSubject.eliminate(greeting, "Informal")) {
			type Filtered = Enum<
				| [kind: "Formal", name: string]
				| [kind: "HappyBirthday", greeting: BirthdayGreeting]
			>;

			assertType<IsExact<typeof greeting, Filtered>>(true);
		} else {
			assertType<IsExact<typeof greeting, Greeting>>(true);

			assertUnreachable(
				"eliminating a variant the greeting does not hold should hold",
			);
		}
	});
});

Deno.test("eliminateAll() eliminates multiple variants at once", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Returns true & narrows when variant isn't in list", () => {
		// When/Then: eliminateAll() returns true & narrows when variant isn't in list
		if (
			TestSubject.eliminateAll(greeting, new Set(["Informal", "HappyBirthday"]))
		) {
			type Filtered = Enum<[kind: "Formal", name: string]>;

			assertType<IsExact<typeof greeting, Filtered>>(true);
		} else {
			assertType<IsExact<typeof greeting, Greeting>>(true);

			assertUnreachable(
				"eliminateAll should hold when the set lacks the greeting's variant",
			);
		}
	});

	await t.step("Returns false when variant matches list", () => {
		// When/Then: eliminateAll() returns false when variant matches list
		if (
			TestSubject.eliminateAll(greeting, new Set(["Formal", "HappyBirthday"]))
		) {
			type Filtered = Enum<[kind: "Informal", name: string]>;

			assertType<IsExact<typeof greeting, Filtered>>(true);

			assertUnreachable(
				"eliminateAll should fail when the set has the greeting's variant",
			);
		}
	});
});

Deno.test("assertEliminated() eliminates or throws", async (t) => {
	// Given: an Informal greeting
	const greeting = new Greeting("Informal", "Cady");

	await t.step("Proceeds when variant doesn't match second arg", () => {
		// When: calling assertEliminated()
		TestSubject.assertEliminated(greeting, "Formal");

		type Filtered = Enum<
			| [kind: "Informal", name: string]
			| [kind: "HappyBirthday", greeting: BirthdayGreeting]
		>;

		// Then: proceeds when variant doesn't match second arg
		assertType<IsExact<typeof greeting, Filtered>>(true);
	});

	await t.step("Errors when variant matches", async (t) => {
		await t.step("Uses message passed in", () => {
			/** The message the caller passes for the panic. */
			const MESSAGE = "message";

			// When: assertEliminated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertEliminated(greeting, "Informal", MESSAGE);

					type Filtered = Enum<
						| [kind: "Formal", name: string]
						| [kind: "HappyBirthday", greeting: BirthdayGreeting]
					>;

					assertType<IsExact<typeof greeting, Filtered>>(true);
				},
				Panic,
				undefined,
				"assertEliminated should panic on the variant the greeting holds",
			);

			// Then: the panic carries the message passed in
			assertEquals(
				error.message,
				MESSAGE,
				"the panic should carry the message passed in",
			);
		});

		await t.step("Generates message otherwise", () => {
			// When: assertEliminated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertEliminated(greeting, "Informal");

					type Filtered = Enum<
						| [kind: "Formal", name: string]
						| [kind: "HappyBirthday", greeting: BirthdayGreeting]
					>;

					assertType<IsExact<typeof greeting, Filtered>>(true);
				},
				Panic,
				undefined,
				"assertEliminated should panic on the variant the greeting holds",
			);

			// Then: the panic carries a generated message
			assertEquals(
				error.message,
				"Enum should not be Informal",
				"the panic should name the variant that was not eliminated",
			);
		});
	});
});

Deno.test("assertAllEliminated() eliminates or throws", async (t) => {
	// Given: an Informal greeting
	const greeting = new Greeting("Informal", "Cady");

	await t.step("Proceeds when variant doesn't match any in set", () => {
		// When: calling assertAllEliminated()
		TestSubject.assertAllEliminated(
			greeting,
			new Set(["Formal", "HappyBirthday"]),
		);

		type Filtered = Enum<[kind: "Informal", name: string]>;

		// Then: proceeds when variant doesn't match any in set
		assertType<IsExact<typeof greeting, Filtered>>(true);
	});

	await t.step("Errors when variant matches any in set", async (t) => {
		await t.step("Uses message passed in", () => {
			/** The message the caller passes for the panic. */
			const MESSAGE = "custom message";

			// When: assertAllEliminated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertAllEliminated(
						greeting,
						new Set(["Informal", "Formal"]),
						MESSAGE,
					);

					type Filtered = Enum<
						[kind: "HappyBirthday", greeting: BirthdayGreeting]
					>;

					assertType<IsExact<typeof greeting, Filtered>>(true);
				},
				Panic,
				undefined,
				"assertAllEliminated should panic when the set has the greeting's variant",
			);

			// Then: the panic carries the message passed in
			assertEquals(
				error.message,
				MESSAGE,
				"the panic should carry the message passed in",
			);
		});

		await t.step("Generates message otherwise", () => {
			// When: assertAllEliminated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertAllEliminated(
						greeting,
						new Set(["Informal", "HappyBirthday"]),
					);

					type Filtered = Enum<[kind: "Formal", name: string]>;

					assertType<IsExact<typeof greeting, Filtered>>(true);
				},
				Panic,
				undefined,
				"assertAllEliminated should panic when the set has the greeting's variant",
			);

			// Then: the panic carries a generated message
			assertEquals(
				error.message,
				"Enum should not be any one of Informal, or HappyBirthday, but it was Informal",
				"the panic should name the eliminated variants and the actual one",
			);
		});
	});
});

Deno.test("assertEliminated() and assertAllEliminated() panic with an enum/ForbiddenVariant issue as the cause", async (t) => {
	// Given: a Formal greeting, whose payload is a name
	/** The name the greeting holds. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("assertEliminated()", () => {
		// When: assertEliminated() panics, as the greeting is one of the kinds it rules out
		const thrown = assertThrows(
			() => TestSubject.assertEliminated(greeting, "Formal"),
			Panic,
			undefined,
			"assertEliminated should panic on a greeting it rules out",
		);

		// Then: the panic is named after the issue that is its cause
		assertEquals(
			thrown.name,
			"Panic (enum/ForbiddenVariant)",
			"the panic should be named after its issue's code",
		);

		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			"enum/ForbiddenVariant",
			"the issue's code should name the mismatch",
		);

		// Then: its message names the kinds only, not the greeting's payload
		assertEquals(
			message(cause),
			"Expected anything but Formal, found Formal.",
			"the issue's message should name the kinds, in stable words",
		);

		// Then: its facts hold the greeting, and the name it holds as the cause
		assertEquals(
			value(cause),
			{ forbidden: ["Formal"], actual: greeting, cause: NAME },
			"the issue should hold the kinds ruled out, the greeting, and its payload as the cause",
		);
	});

	await t.step("assertAllEliminated()", () => {
		// When: assertAllEliminated() panics, as the greeting is one of the kinds it rules out
		const thrown = assertThrows(
			() =>
				TestSubject.assertAllEliminated(
					greeting,
					new Set(["Formal", "HappyBirthday"]),
				),
			Panic,
			undefined,
			"assertAllEliminated should panic on a greeting it rules out",
		);

		// Then: its cause is an issue holding every kind, in the set's order
		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			"enum/ForbiddenVariant",
			"the issue's code should name the mismatch",
		);

		assertEquals(
			message(cause),
			"Expected anything but Formal or HappyBirthday, found Formal.",
			'the issue\'s message should join the kinds with " or "',
		);

		assertEquals(
			value(cause),
			{ forbidden: ["Formal", "HappyBirthday"], actual: greeting, cause: NAME },
			"the issue should hold the kinds ruled out, the greeting, and its payload as the cause",
		);
	});

	await t.step("a variant with no payload", () => {
		// Given: a switch that is Off, a variant with no payload
		const off = new Switch("Off");

		// When: assertEliminated() panics on it
		const thrown = assertThrows(
			() => TestSubject.assertEliminated(off, "Off"),
			Panic,
			undefined,
			"assertEliminated should panic on a switch it rules out",
		);

		// Then: the issue's facts have no cause at all
		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			message(cause),
			"Expected anything but Off, found Off.",
			"the issue's message should name the kinds",
		);

		const facts = value(cause);

		assert(
			typeof facts === "object" &&
				facts !== null &&
				!Object.hasOwn(facts, "cause"),
			"a payload-less variant should leave the facts with no cause key",
		);
	});
});

Deno.test("inspectEliminated() calls inspector when variant is eliminated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Calls inspector with union value when eliminated", () => {
		// When: calling inspectEliminated()
		let called = false;
		let receivedValue: string | BirthdayGreeting | undefined;

		TestSubject.inspectEliminated(greeting, "Informal", (value) => {
			called = true;
			receivedValue = value;
		});

		// Then: calls inspector with union value when eliminated
		assertEquals(
			called,
			true,
			"the inspector should run when the variant is eliminated",
		);

		assertEquals(
			receivedValue,
			NAME,
			"the inspector should receive the remaining variant's value",
		);
	});

	await t.step("Does not call inspector when variant is not eliminated", () => {
		// When: calling inspectEliminated()
		let called = false;

		TestSubject.inspectEliminated(greeting, "Formal", () => {
			called = true;
		});

		// Then: does not call inspector when variant is not eliminated
		assertEquals(
			called,
			false,
			"the inspector should not run when the variant is not eliminated",
		);
	});
});

Deno.test("inspectAllEliminated() calls inspector when all variants eliminated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Calls inspector with enum when all eliminated", () => {
		// When: calling inspectAllEliminated()
		let called = false;
		let receivedVariant: [string, ...unknown[]] | undefined;

		TestSubject.inspectAllEliminated(
			greeting,
			new Set(["Informal", "HappyBirthday"]),
			(variant) => {
				called = true;
				receivedVariant = variant;
			},
		);

		// Then: calls inspector with enum when all eliminated
		assertEquals(
			called,
			true,
			"the inspector should run when the set lacks the greeting's variant",
		);

		assertEquals(
			receivedVariant,
			["Formal", NAME],
			"the inspector should receive the whole variant tuple",
		);
	});

	await t.step("Does not call inspector when variant matches", () => {
		// When: calling inspectAllEliminated()
		let called = false;

		TestSubject.inspectAllEliminated(
			greeting,
			new Set(["Formal", "HappyBirthday"]),
			() => {
				called = true;
			},
		);

		// Then: does not call inspector when variant matches
		assertEquals(
			called,
			false,
			"the inspector should not run when the set has the greeting's variant",
		);
	});
});

Deno.test("iterEliminated() yields value when variant is eliminated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Yields union value when eliminated", () => {
		// When: calling iterEliminated()
		const results = Array.from(
			TestSubject.iterEliminated(greeting, "Informal"),
		);

		// Then: yields union value when eliminated
		assertEquals(
			results.length,
			1,
			"an eliminated variant should yield exactly once",
		);

		assertEquals(
			results[0],
			NAME,
			"an eliminated variant should yield the remaining value",
		);
	});

	await t.step("Yields nothing when variant is not eliminated", () => {
		// When: calling iterEliminated()
		const results = Array.from(TestSubject.iterEliminated(greeting, "Formal"));

		// Then: yields nothing when variant is not eliminated
		assertEquals(
			results.length,
			0,
			"a variant that is not eliminated should yield nothing",
		);
	});
});

Deno.test("iterAllEliminated() yields enum when all variants eliminated", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Yields enum when all eliminated", () => {
		// When: calling iterAllEliminated()
		const results = Array.from(
			TestSubject.iterAllEliminated(
				greeting,
				new Set(["Informal", "HappyBirthday"]),
			),
		);

		// Then: yields enum when all eliminated
		assertEquals(
			results.length,
			1,
			"a greeting whose variant is not in the set should yield exactly once",
		);

		assertEquals(
			results[0],
			greeting,
			"a greeting whose variant is not in the set should yield itself",
		);
	});

	await t.step("Yields nothing when variant matches", () => {
		// When: calling iterAllEliminated()
		const results = Array.from(
			TestSubject.iterAllEliminated(
				greeting,
				new Set(["Formal", "HappyBirthday"]),
			),
		);

		// Then: yields nothing when variant matches
		assertEquals(
			results.length,
			0,
			"a greeting whose variant is in the set should yield nothing",
		);
	});
});
