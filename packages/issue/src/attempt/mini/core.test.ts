import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { AlreadyHandled, Attempt, Failed, Handled, Panicked } from "./core.ts";

Deno.test("AlreadyHandled() holds the residue the issue already had", () => {
	// Given: a residue
	const residue = { port: 8080 };

	// When: building the attempt
	const attempt = AlreadyHandled(residue);

	// Then: it is an AlreadyHandled Attempt, an Enum, holding the residue
	assertInstanceOf(attempt, Attempt, "AlreadyHandled should build an Attempt");

	assertInstanceOf(attempt, Enum, "an Attempt should be an Enum");

	assertEquals(
		unionKinds(attempt),
		"AlreadyHandled",
		"AlreadyHandled should build the AlreadyHandled variant",
	);

	assertEquals(
		union(attempt),
		residue,
		"an AlreadyHandled attempt should hold the issue's earlier residue",
	);
});

Deno.test("Handled() holds the residue this attempt switched the issue to", () => {
	// Given: a residue
	/** The residue the attempt switched the issue to. */
	const PORT = 8080;

	// When: building the attempt
	const attempt = Handled(PORT);

	// Then: it is a Handled Attempt holding the residue
	assertInstanceOf(attempt, Attempt, "Handled should build an Attempt");

	assertEquals(
		unionKinds(attempt),
		"Handled",
		"Handled should build the Handled variant",
	);

	assertEquals(
		union(attempt),
		PORT,
		"a Handled attempt should hold the residue it switched the issue to",
	);
});

Deno.test("Failed() holds the recovery's error", () => {
	// Given: an error
	/** The error the recovery reported. */
	const OFFLINE = "offline";

	// When: building the attempt
	const attempt = Failed(OFFLINE);

	// Then: it is a Failed Attempt holding the error
	assertInstanceOf(attempt, Attempt, "Failed should build an Attempt");

	assertEquals(
		unionKinds(attempt),
		"Failed",
		"Failed should build the Failed variant",
	);

	assertEquals(
		union(attempt),
		OFFLINE,
		"a Failed attempt should hold the recovery's error",
	);
});

Deno.test("attempts are equal by variant and payload", () => {
	// Given: attempts with the same and differing parts
	/** The residue the compared attempts share. */
	const RESIDUE = 1;

	/** A residue different from {@linkcode RESIDUE}. */
	const OTHER_RESIDUE = 2;

	// When: comparing them structurally

	// Then: only a matching variant and payload are equal
	assertEquals(
		Handled(RESIDUE),
		Handled(RESIDUE),
		"attempts of the same variant and payload should be equal",
	);

	assertNotEquals(
		Handled(RESIDUE),
		Handled(OTHER_RESIDUE),
		"attempts with different payloads should differ",
	);

	assertNotEquals(
		Handled(RESIDUE),
		AlreadyHandled(RESIDUE),
		"attempts of different variants should differ, even with one payload",
	);
});

Deno.test("Attempt is covariant: a narrow attempt fits a wider type", () => {
	// Given: an attempt that never fails
	const handled: Attempt<number, never> = Handled(1);

	// When: it is viewed with wider type parameters
	const widened: Attempt<number | string, Error> = handled;

	// Then: it is the same value
	assertEquals(
		widened,
		handled,
		"widening an attempt's type should leave its value as it was",
	);
});

Deno.test("Panicked() holds the payload a recovery panicked with", () => {
	// Given: a panic payload
	const payload = new Error("bad cache");

	// When: building the attempt
	const attempt = Panicked<number, string>(payload);

	// Then: it is a Panicked Attempt, an Enum, holding the payload
	assertInstanceOf(attempt, Attempt, "Panicked should build an Attempt");

	assertInstanceOf(attempt, Enum, "a Panicked attempt should be an Enum");

	assertEquals(
		unionKinds(attempt),
		"Panicked",
		"Panicked should build the Panicked variant",
	);

	assertEquals(
		union(attempt),
		payload,
		"a Panicked attempt should hold the panic payload",
	);
});
