/** The main Attempt, in method form. */

import { Option } from "@sekhmet/enum/option";
import { Result } from "@sekhmet/enum/result";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { AlreadyHandled, Attempt, Failed, Handled, Panicked } from "./mod.ts";

Deno.test("main Attempt is a mini one, and fromMini views a mini one", () => {
	// Given: a mini attempt and a main one
	const fromMini = Attempt.fromMini(mini.Handled(1));
	const main = Handled(1);

	// When: each is checked against both classes

	// Then: both are main and mini, so either API accepts them
	assertInstanceOf(
		fromMini,
		Attempt,
		"fromMini should view a mini attempt as a main one",
	);

	assertInstanceOf(
		main,
		mini.Attempt,
		"a main attempt should also be a mini one",
	);

	assertEquals(
		mini.isHandled(main),
		true,
		"the mini API should accept a main attempt",
	);

	assertEquals(
		fromMini.isHandled(),
		true,
		"the main view should answer through its methods",
	);
});

Deno.test("methods chain, and convert to main Option and Result", () => {
	// Given: one attempt of each variant
	/** The error the failed recovery reported; its length is the mapped error. */
	const OFFLINE = "offline";

	/** The residue the Handled attempt holds. */
	const REPAIRED = 2;

	/** The residue to fall back to. */
	const FALLBACK = 0;

	const failed: Attempt<number, string> = Failed(OFFLINE);

	// When: chaining methods on them
	const residue = AlreadyHandled(1)
		.map((n) => n + 1)
		.residue();
	// {}
	const error = failed.mapFailed((e) => e.length).failed();
	const result = Handled(REPAIRED).toResult();

	// Then: the readers return main classes, so chaining continues
	assertInstanceOf(residue, Option, "residue() should return a main Option");

	assertInstanceOf(result, Result, "toResult() should return a main Result");

	assertEquals(
		residue.unwrap(),
		2,
		"map should have mapped the AlreadyHandled residue before it was read",
	);

	assertEquals(
		error.unwrap(),
		OFFLINE.length,
		"mapFailed should have mapped the Failed error before it was read",
	);

	assertEquals(
		result.unwrap(),
		REPAIRED,
		"toResult() should hold a Handled attempt's residue as Ok",
	);

	assertEquals(
		failed.unwrapOr(FALLBACK),
		FALLBACK,
		"unwrapOr() should give the fallback for a Failed attempt",
	);

	assertEquals(
		failed.isResolved(),
		false,
		"a Failed attempt should not count as resolved",
	);
});

Deno.test("alreadyHandled() and handled() read main Options of their own variant", () => {
	// Given: an attempt of each handled variant
	/** The residue both attempts hold. */
	const PORT = 8080;

	const earlier = AlreadyHandled<number, string>(PORT);
	const repaired = Handled<number, string>(PORT);

	// When: reading each with both accessors
	const fromEarlier = [earlier.alreadyHandled(), earlier.handled()];
	const fromRepaired = [repaired.alreadyHandled(), repaired.handled()];

	// Then: each is a main Option, Some only for its own variant
	assertInstanceOf(
		fromEarlier[0],
		Option,
		"alreadyHandled() should return a main Option",
	);

	assertEquals(
		fromEarlier.map((read) => read.isSome()),
		[true, false],
		"an AlreadyHandled attempt should read only through alreadyHandled()",
	);

	assertEquals(
		fromRepaired.map((read) => read.unwrapOr(0)),
		[0, PORT],
		"a Handled attempt should read its residue only through handled()",
	);
});

Deno.test("main …And methods keep a narrowed attempt in their false branch", () => {
	// Given: a main attempt already narrowed to AlreadyHandled
	/** The port the attempt holds, above {@linkcode PRIVILEGED_PORT_LIMIT}. */
	const PORT = 8080;

	/** The port the failing predicate must stay under. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const already: Attempt<number, string> = AlreadyHandled(PORT);

	assert(
		already.isAlreadyHandled(),
		"the attempt should narrow to AlreadyHandled",
	);

	// When: isAlreadyHandledAnd's predicate fails on it

	// Then: the false branch still holds the narrowed attempt, not never
	if (!already.isAlreadyHandledAnd((port) => port < PRIVILEGED_PORT_LIMIT)) {
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = already;

		assertEquals(
			already.unwrap(),
			PORT,
			"the false branch should still read the narrowed attempt's residue",
		);
	} else {
		assert(false, "8080 shouldn't pass as a low port");
	}
});

Deno.test("main Panicked chains its predicates and converts to a main Outcome", () => {
	// Given: a main panicked attempt
	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);

	// When: reading it through its methods
	const outcome = broken.map((port) => port + 1).toOutcome();

	// Then: it is Panicked throughout, and the outcome is main
	assert(broken.isPanicked(), "a Panicked attempt should answer isPanicked");

	assertEquals(
		broken.isResolved(),
		false,
		"a Panicked attempt should not count as resolved",
	);

	assertInstanceOf(
		outcome,
		Outcome,
		"toOutcome() should return a main Outcome",
	);

	assertStrictEquals(
		outcome.unwrapPanicked(),
		bug,
		"map should pass the panic through, so the Outcome holds the payload",
	);

	assertEquals(
		broken.panicked().unwrap(),
		bug,
		"panicked() should read the payload",
	);
});
