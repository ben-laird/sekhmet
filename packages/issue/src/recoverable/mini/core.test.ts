import { Enum, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { Handled, Recoverable, Unhandled } from "./core.ts";

Deno.test("a Recoverable is an Enum holding its variant", () => {
	// Given: an unhandled and a handled state
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	/** The port the handled state holds. */
	const PORT = 8080;

	const unhandled = new Recoverable<string, number>("Unhandled", PATH);
	const handled = new Recoverable<string, number>("Handled", PORT);

	// When: each is read as an enum

	// Then: each is an Enum, with its kind and the value it holds
	assertInstanceOf(unhandled, Enum, "a Recoverable should be an Enum");

	assertEquals(
		[unionKinds(unhandled), union(unhandled)],
		["Unhandled", PATH],
		"an unhandled state should be the Unhandled variant holding its value",
	);

	assertEquals(
		[unionKinds(handled), union(handled)],
		["Handled", PORT],
		"a handled state should be the Handled variant holding its residue",
	);
});

Deno.test("a Recoverable is covariant in both type parameters", () => {
	// Given: a state over a wide value and a wide residue
	const wide: Recoverable<string | number, number | boolean> = Unhandled(1);

	// When: it is widened
	const wider: Recoverable<unknown, unknown> = wide;

	// When: narrowing either parameter is written
	// @ts-expect-error: narrowing T is rejected
	const _narrowedT: Recoverable<string, number | boolean> = wide;
	// @ts-expect-error: narrowing R is rejected
	const _narrowedR: Recoverable<string | number, number> = wide;

	// Then: the widened state is the same one
	assertEquals(wider, wide, "widening should leave the state as it is");
});

Deno.test("Unhandled and Handled construct their variants", () => {
	// Given: a value and a residue
	/** The config path the unhandled state is built with. */
	const PATH = "app.json";

	/** The port the handled state is built with. */
	const PORT = 8080;

	// When: each is built into a state with its constructor
	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// Then: each is a Recoverable of that variant, holding what it was given
	assertInstanceOf(
		pending,
		Recoverable,
		"Unhandled should construct a Recoverable",
	);

	assertEquals(
		[unionKinds(pending), union(pending)],
		["Unhandled", PATH],
		"Unhandled should build the Unhandled variant holding its value",
	);

	assertEquals(
		[unionKinds(done), union(done)],
		["Handled", PORT],
		"Handled should build the Handled variant holding its residue",
	);
});
