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
import { match, union } from "./exit.ts";
import * as TestSubject from "./isolate.ts";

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

Deno.test("isolate() isolates a specific variant", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Returns true and narrows when variant matches", () => {
		// When/Then: isolate() returns true and narrows when variant matches
		if (TestSubject.isolate(greeting, "Formal")) {
			type Isolated = Enum<[kind: "Formal", name: string]>;

			assertType<IsExact<typeof greeting, Isolated>>(true);
		} else {
			assertUnreachable("isolating the variant a greeting holds should hold");
		}
	});

	await t.step("Returns false when variant doesn't match", () => {
		// When/Then: isolate() returns false when variant doesn't match
		if (TestSubject.isolate(greeting, "Informal")) {
			assertUnreachable(
				"isolating a variant the greeting does not hold should fail",
			);
		} else {
			assertType<IsExact<typeof greeting, Greeting>>(true);
		}
	});
});

Deno.test("isolateAnd() isolates variant with additional predicate", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Returns true when variant and predicate match", () => {
		// When/Then: isolateAnd() returns true when variant and predicate match,
		// narrowing the name to "Cady" (TypeScript infers the predicate as a guard)
		if (TestSubject.isolateAnd(greeting, "Formal", (name) => name === NAME)) {
			type Isolated = Enum<[kind: "Formal", name: "Cady"]>;

			assertType<IsExact<typeof greeting, Isolated>>(true);
		} else {
			assertUnreachable(
				"isolateAnd should hold when the variant and its predicate both match",
			);
		}
	});

	await t.step(
		"Returns false when variant matches but predicate doesn't",
		() => {
			/** A name other than the one the greeting addresses. */
			const OTHER_NAME = "Alice";

			// When/Then: isolateAnd() returns false when variant matches but predicate doesn't
			if (
				TestSubject.isolateAnd(
					greeting,
					"Formal",
					(name) => name === OTHER_NAME,
				)
			) {
				assertUnreachable("isolateAnd should fail when its predicate fails");
			}
		},
	);

	await t.step("Returns false when variant doesn't match", () => {
		// When/Then: isolateAnd() returns false when variant doesn't match
		if (TestSubject.isolateAnd(greeting, "Informal", (name) => name === NAME)) {
			assertUnreachable(
				"isolateAnd should fail when the variant does not match, whatever the predicate",
			);
		}
	});
});

Deno.test("isolateAnd() narrows the value to a type-guard predicate", async (t) => {
	type Reading = Split<{ Value: [value: string | number]; Missing: [] }>;
	class Sensor extends Enum<Reading> {}

	await t.step("a valued variant's value narrows to the guarded type", () => {
		// Given: a sensor whose value may be a string or a number
		/** A numeric reading, which the number guard accepts. */
		const READING = 42;

		const sensor = new Sensor("Value", READING);

		// When: isolating Value with a guard for numbers
		if (
			TestSubject.isolateAnd(
				sensor,
				"Value",
				(value): value is number => typeof value === "number",
			)
		) {
			// Then: only the Value variant remains, and its value is a number
			const value = union(sensor);
			assertType<IsExact<typeof value, number>>(true);

			assertEquals(value, READING, "the narrowed value should be the reading");

			assertEquals(
				match(sensor)({ Value: (n) => n.toFixed(1) }),
				"42.0",
				"a match on the narrowed sensor should need only the Value arm",
			);
		} else {
			assertUnreachable("a numeric reading should pass the number guard");
		}
	});

	await t.step("a boolean predicate keeps the variant's value type", () => {
		// Given: a sensor whose value may be a string or a number
		const sensor = new Sensor("Value", 42);

		// When: isolating Value with a plain boolean predicate
		if (TestSubject.isolateAnd(sensor, "Value", (value) => value !== "")) {
			// Then: the value type is unchanged
			assertType<
				IsExact<typeof sensor, Enum<[kind: "Value", value: string | number]>>
			>(true);
		} else {
			assertUnreachable(
				"a non-empty reading should pass the boolean predicate",
			);
		}
	});

	await t.step("a value-less variant narrows to that variant", () => {
		// Given: a sensor with no reading
		const sensor = new Sensor("Missing");

		// When: isolating Missing with a guard on its (absent) value
		if (
			TestSubject.isolateAnd(
				sensor,
				"Missing",
				(value): value is undefined => value === undefined,
			)
		) {
			// Then: the sensor is the Missing variant
			assertType<IsExact<typeof sensor, Enum<[kind: "Missing"]>>>(true);
		} else {
			assertUnreachable(
				"a Missing sensor should pass a guard on its absent value",
			);
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a sensor holding a string
		const sensor = new Sensor("Value", "high");

		// When: the numeric guard fails
		if (
			TestSubject.isolateAnd(
				sensor,
				"Value",
				(value): value is number => typeof value === "number",
			)
		) {
			assertUnreachable("a string reading should fail the number guard");
		} else {
			// Then: the sensor keeps its declared type
			assertType<IsExact<typeof sensor, Sensor>>(true);
		}
	});
});

Deno.test("isolateAny() isolates any variant from a set", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Returns true when variant matches any in set", () => {
		// When/Then: isolateAny() returns true when variant matches any in set
		if (TestSubject.isolateAny(greeting, new Set(["Formal", "Informal"]))) {
			type Isolated = Enum<
				[kind: "Formal", name: string] | [kind: "Informal", name: string]
			>;

			assertType<IsExact<typeof greeting, Isolated>>(true);
		} else {
			assertUnreachable(
				"isolateAny should hold when the set has the greeting's variant",
			);
		}
	});

	await t.step("Returns false when variant doesn't match any in set", () => {
		// When/Then: isolateAny() returns false when variant doesn't match any in set
		if (
			TestSubject.isolateAny(greeting, new Set(["Informal", "HappyBirthday"]))
		) {
			assertUnreachable(
				"isolateAny should fail when the set lacks the greeting's variant",
			);
		}
	});
});

Deno.test("assertIsolated() isolates or throws", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Proceeds when variant matches", () => {
		// When: calling assertIsolated()
		TestSubject.assertIsolated(greeting, "Formal");

		type Isolated = Enum<[kind: "Formal", name: string]>;

		// Then: proceeds when variant matches
		assertType<IsExact<typeof greeting, Isolated>>(true);
	});

	await t.step("Panics when variant doesn't match", async (t) => {
		await t.step("Uses message passed in", () => {
			/** The message the caller passes for the panic. */
			const MESSAGE = "custom message";

			// When: assertIsolated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertIsolated(greeting, "Informal", MESSAGE);
				},
				Panic,
				undefined,
				"assertIsolated should panic on a variant the greeting does not hold",
			);

			// Then: the panic carries the message passed in
			assertEquals(
				error.message,
				MESSAGE,
				"the panic should carry the message passed in",
			);
		});

		await t.step("Generates message otherwise", () => {
			// When: assertIsolated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertIsolated(greeting, "Informal");
				},
				Panic,
				undefined,
				"assertIsolated should panic on a variant the greeting does not hold",
			);

			// Then: the panic carries a generated message
			assertEquals(
				error.message,
				"Enum should be Informal, but it was Formal",
				"the panic should name the expected and the actual variant",
			);
		});
	});
});

Deno.test("assertAnyIsolated() isolates or throws", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Proceeds when variant matches any in set", () => {
		// When: calling assertAnyIsolated()
		TestSubject.assertAnyIsolated(greeting, new Set(["Formal", "Informal"]));

		type Isolated = Enum<
			[kind: "Formal", name: string] | [kind: "Informal", name: string]
		>;

		// Then: proceeds when variant matches any in set
		assertType<IsExact<typeof greeting, Isolated>>(true);
	});

	await t.step("Panics when variant doesn't match any in set", async (t) => {
		await t.step("Uses message passed in", () => {
			/** The message the caller passes for the panic. */
			const MESSAGE = "custom message";

			// When: assertAnyIsolated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertAnyIsolated(
						greeting,
						new Set(["Informal", "HappyBirthday"]),
						MESSAGE,
					);
				},
				Panic,
				undefined,
				"assertAnyIsolated should panic when the set lacks the greeting's variant",
			);

			// Then: the panic carries the message passed in
			assertEquals(
				error.message,
				MESSAGE,
				"the panic should carry the message passed in",
			);
		});

		await t.step("Generates message otherwise", () => {
			// When: assertAnyIsolated() panics on a matching variant
			const error = assertThrows(
				() => {
					TestSubject.assertAnyIsolated(
						greeting,
						new Set(["Informal", "HappyBirthday"]),
					);
				},
				Panic,
				undefined,
				"assertAnyIsolated should panic when the set lacks the greeting's variant",
			);

			// Then: the panic carries a generated message
			assertEquals(
				error.message,
				"Enum should be any one of Informal, or HappyBirthday, but it was Formal",
				"the panic should name the expected variants and the actual one",
			);
		});
	});
});

Deno.test("assertIsolated() and assertAnyIsolated() panic with an enum/UnexpectedVariant issue as the cause", async (t) => {
	// Given: a Formal greeting, whose payload is a name
	/** The name the greeting holds. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("assertIsolated()", () => {
		// When: assertIsolated() panics, as the greeting is none of the kinds it expects
		const thrown = assertThrows(
			() => TestSubject.assertIsolated(greeting, "Informal"),
			Panic,
			undefined,
			"assertIsolated should panic on a greeting it rules out",
		);

		// Then: the panic is named after the issue that is its cause
		assertEquals(
			thrown.name,
			"Panic (enum/UnexpectedVariant)",
			"the panic should be named after its issue's code",
		);

		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			"enum/UnexpectedVariant",
			"the issue's code should name the mismatch",
		);

		// Then: its message names the kinds only, not the greeting's payload
		assertEquals(
			message(cause),
			"Expected Informal, found Formal.",
			"the issue's message should name the kinds, in stable words",
		);

		// Then: its facts hold the greeting, and the name it holds as the cause
		assertEquals(
			value(cause),
			{ expected: ["Informal"], actual: greeting, cause: NAME },
			"the issue should hold the kinds expected, the greeting, and its payload as the cause",
		);
	});

	await t.step("assertAnyIsolated()", () => {
		// When: assertAnyIsolated() panics, as the greeting is none of the kinds it expects
		const thrown = assertThrows(
			() =>
				TestSubject.assertAnyIsolated(
					greeting,
					new Set(["Informal", "HappyBirthday"]),
				),
			Panic,
			undefined,
			"assertAnyIsolated should panic on a greeting it rules out",
		);

		// Then: its cause is an issue holding every kind, in the set's order
		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			code(cause),
			"enum/UnexpectedVariant",
			"the issue's code should name the mismatch",
		);

		assertEquals(
			message(cause),
			"Expected Informal or HappyBirthday, found Formal.",
			'the issue\'s message should join the kinds with " or "',
		);

		assertEquals(
			value(cause),
			{
				expected: ["Informal", "HappyBirthday"],
				actual: greeting,
				cause: NAME,
			},
			"the issue should hold the kinds expected, the greeting, and its payload as the cause",
		);
	});

	await t.step("a variant with no payload", () => {
		// Given: a switch that is Off, a variant with no payload
		const off = new Switch("Off");

		// When: assertIsolated() panics on it
		const thrown = assertThrows(
			() => TestSubject.assertIsolated(off, "On"),
			Panic,
			undefined,
			"assertIsolated should panic on a switch it rules out",
		);

		// Then: the issue's facts have no cause at all
		const cause = readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			message(cause),
			"Expected On, found Off.",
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

Deno.test("inspectIsolated() calls inspector when variant is isolated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Calls inspector with union value when isolated", () => {
		// When: calling inspectIsolated()
		let called = false;
		let receivedValue: string | BirthdayGreeting | undefined;

		TestSubject.inspectIsolated(greeting, "Formal", (value) => {
			called = true;
			receivedValue = value;
		});

		// Then: calls inspector with union value when isolated
		assertEquals(
			called,
			true,
			"the inspector should run when the variant is isolated",
		);

		assertEquals(
			receivedValue,
			NAME,
			"the inspector should receive the variant's value",
		);
	});

	await t.step("Does not call inspector when variant is not isolated", () => {
		// When: calling inspectIsolated()
		let called = false;

		TestSubject.inspectIsolated(greeting, "Informal", () => {
			called = true;
		});

		// Then: does not call inspector when variant is not isolated
		assertEquals(
			called,
			false,
			"the inspector should not run when the variant is not isolated",
		);
	});
});

Deno.test("inspectAnyIsolated() calls inspector when any variant isolated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Calls inspector with variant when any isolated", () => {
		// When: calling inspectAnyIsolated()
		let called = false;
		let receivedVariant: [string, ...unknown[]] | undefined;

		TestSubject.inspectAnyIsolated(
			greeting,
			new Set(["Formal", "Informal"]),
			(variant) => {
				called = true;
				receivedVariant = variant;
			},
		);

		// Then: calls inspector with variant when any isolated
		assertEquals(
			called,
			true,
			"the inspector should run when the set has the greeting's variant",
		);

		assertEquals(
			receivedVariant,
			["Formal", NAME],
			"the inspector should receive the whole variant tuple",
		);
	});

	await t.step("Does not call inspector when no variant matches", () => {
		// When: calling inspectAnyIsolated()
		let called = false;

		TestSubject.inspectAnyIsolated(
			greeting,
			new Set(["Informal", "HappyBirthday"]),
			() => {
				called = true;
			},
		);

		// Then: does not call inspector when no variant matches
		assertEquals(
			called,
			false,
			"the inspector should not run when the set lacks the greeting's variant",
		);
	});
});

Deno.test("iterIsolated() yields value when variant is isolated", async (t) => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = new Greeting("Formal", NAME);

	await t.step("Yields union value when isolated", () => {
		// When: calling iterIsolated()
		const results = Array.from(TestSubject.iterIsolated(greeting, "Formal"));

		// Then: yields union value when isolated
		assertEquals(
			results.length,
			1,
			"an isolated variant should yield exactly once",
		);

		assertEquals(
			results[0],
			NAME,
			"an isolated variant should yield its value",
		);
	});

	await t.step("Yields nothing when variant is not isolated", () => {
		// When: calling iterIsolated()
		const results = Array.from(TestSubject.iterIsolated(greeting, "Informal"));

		// Then: yields nothing when variant is not isolated
		assertEquals(
			results.length,
			0,
			"a variant that is not isolated should yield nothing",
		);
	});
});

Deno.test("iterAnyIsolated() yields enum when any variant isolated", async (t) => {
	// Given: a Formal greeting
	const greeting = new Greeting("Formal", "Cady");

	await t.step("Yields enum when any isolated", () => {
		// When: calling iterAnyIsolated()
		const results = Array.from(
			TestSubject.iterAnyIsolated(greeting, new Set(["Formal", "Informal"])),
		);

		// Then: yields enum when any isolated
		assertEquals(
			results.length,
			1,
			"a greeting whose variant is in the set should yield exactly once",
		);

		assertEquals(
			results[0],
			greeting,
			"a greeting whose variant is in the set should yield itself",
		);
	});

	await t.step("Yields nothing when no variant matches", () => {
		// When: calling iterAnyIsolated()
		const results = Array.from(
			TestSubject.iterAnyIsolated(
				greeting,
				new Set(["Informal", "HappyBirthday"]),
			),
		);

		// Then: yields nothing when no variant matches
		assertEquals(
			results.length,
			0,
			"a greeting whose variant is not in the set should yield nothing",
		);
	});
});
