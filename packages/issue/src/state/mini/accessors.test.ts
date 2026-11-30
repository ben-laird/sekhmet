import { None, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";
import { residue, value } from "./accessors.ts";
import { Handled, Unhandled } from "./core.ts";

Deno.test("value reads an Unhandled state's value, and None otherwise", () => {
	// Given: an unhandled and a handled state
	const pending = Unhandled<string, number>("app.json");
	const done = Handled<string, number>(8080);

	// When: the value of each is read
	// Then: only the unhandled state has one
	assertEquals(value(pending), Some("app.json"));

	assertEquals(value(done), None());
});

Deno.test("residue reads a Handled state's residue, and None otherwise", () => {
	// Given: an unhandled and a handled state
	const pending = Unhandled<string, number>("app.json");
	const done = Handled<string, number>(8080);

	// When: the residue of each is read
	// Then: only the handled state has one
	assertEquals(residue(done), Some(8080));

	assertEquals(residue(pending), None());
});
