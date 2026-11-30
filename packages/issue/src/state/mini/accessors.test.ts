import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { handled, unhandled } from "./accessors.ts";
import { Handled, Unhandled } from "./core.ts";

Deno.test("unhandled reads an Unhandled state's value, and None otherwise", () => {
	// Given: an unhandled and a handled state
	/** The config path an unhandled state still holds. */
	const PATH = "app.json";

	/** The port a handled state settled on. */
	const PORT = 8080;

	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// When: the value of each is read

	// Then: only the unhandled state has one
	assertEquals(
		unhandled(pending),
		Some(PATH),
		"an unhandled state should read its value as Some",
	);

	assertEquals(
		unhandled(done),
		None(),
		"a handled state should have no value to read",
	);
});

Deno.test("handled reads a Handled state's residue, and None otherwise", () => {
	// Given: an unhandled and a handled state
	/** The config path an unhandled state still holds. */
	const PATH = "app.json";

	/** The port a handled state settled on. */
	const PORT = 8080;

	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// When: the residue of each is read

	// Then: only the handled state has one
	assertEquals(
		handled(done),
		Some(PORT),
		"a handled state should read its residue as Some",
	);

	assertEquals(
		handled(pending),
		None(),
		"an unhandled state should have no residue to read",
	);
});
