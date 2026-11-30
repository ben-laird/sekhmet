import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Break, Continue, ControlFlow } from "@/src/control-flow/mini/core.ts";
import { Enum } from "@/src/core/mini/core.ts";
import { union, unionKinds } from "@/src/core/mini/exit.ts";

Deno.test("Continue() builds the Continue variant holding the value", () => {
	// Given: a value to go on with
	const value = { depth: 1 };

	// When: wrapping it with Continue()
	const subject = Continue(value);

	// Then: it is a Continue ControlFlow carrying the value
	assertInstanceOf(
		subject,
		ControlFlow,
		"Continue() should build a ControlFlow",
	);

	assertInstanceOf(subject, Enum, "a ControlFlow should be an Enum");

	assertEquals(
		unionKinds(subject),
		"Continue",
		"Continue() should be the Continue variant",
	);

	assertEquals(union(subject), value, "a Continue should carry its value");
});

Deno.test("Break() builds the Break variant holding the value", () => {
	// Given: a value to exit with
	const value = "response";

	// When: wrapping it with Break()
	const subject = Break(value);

	// Then: it is a Break ControlFlow carrying the value
	assertInstanceOf(subject, ControlFlow, "Break() should build a ControlFlow");

	assertEquals(
		unionKinds(subject),
		"Break",
		"Break() should be the Break variant",
	);

	assertEquals(union(subject), value, "a Break should carry its value");
});

Deno.test("ControlFlows are equal by variant and payload", () => {
	// Given: ControlFlows built from equal and differing parts
	/** The payload the compared ControlFlows share. */
	const PAYLOAD = 1;

	/** A payload other than {@linkcode PAYLOAD}. */
	const OTHER_PAYLOAD = 2;

	const same = [Break(PAYLOAD), Break(PAYLOAD)];
	const differentValue = [Break(PAYLOAD), Break(OTHER_PAYLOAD)];
	const differentKind = [Break(PAYLOAD), Continue(PAYLOAD)];

	// When: comparing them structurally

	// Then: only matching variant and payload are equal
	assertEquals(same[0], same[1], "Breaks of the same payload should be equal");

	assertNotEquals(
		differentValue[0],
		differentValue[1],
		"Breaks of different payloads should differ",
	);

	assertNotEquals(
		differentKind[0],
		differentKind[1],
		"a Break and a Continue of one payload should differ",
	);
});

Deno.test("the constructors' never defaults infer a mixed return", () => {
	// Given: a function that breaks on one path and continues on another
	/** A negative input, which takes the Break path. */
	const NEGATIVE = -1;

	const step = (n: number) => {
		if (n < 0) return Break(`negative: ${n}`);
		return Continue(n);
	};

	// When: calling it
	const subject = step(NEGATIVE);

	// Then: its return type is exactly the union of each path, which fits
	// ControlFlow<string, number>
	assertType<
		IsExact<
			typeof subject,
			ControlFlow<string, never> | ControlFlow<never, number>
		>
	>(true);
	const typed: ControlFlow<string, number> = subject;

	assertEquals(
		union(typed),
		`negative: ${NEGATIVE}`,
		"a negative input should break with its message",
	);
});

Deno.test("ControlFlow's continue type defaults to undefined", () => {
	// Given: a ControlFlow naming only its break type
	const subject: ControlFlow<number> = Continue(undefined);

	// When: reading its type

	// Then: it is a ControlFlow<number, undefined>, Rust's ControlFlow<B, ()>
	assertType<IsExact<typeof subject, ControlFlow<number, undefined>>>(true);

	assertEquals(
		union(subject),
		undefined,
		"a Continue of the default type should carry undefined",
	);
});

Deno.test("explicit type parameters name both sides", () => {
	// Given: constructors called with both type parameters
	/** The value the Continue holds. */
	const CONTINUE_VALUE = 1;

	/** The value the Break holds. */
	const BREAK_VALUE = "done";

	const going = Continue<string, number>(CONTINUE_VALUE);
	const stopped = Break<string, number>(BREAK_VALUE);

	// When: reading their types

	// Then: each is exactly a ControlFlow<string, number>
	assertType<IsExact<typeof going, ControlFlow<string, number>>>(true);
	assertType<IsExact<typeof stopped, ControlFlow<string, number>>>(true);

	assertEquals(
		[union(going), union(stopped)],
		[CONTINUE_VALUE, BREAK_VALUE],
		"each explicitly typed ControlFlow should carry its value",
	);
});
