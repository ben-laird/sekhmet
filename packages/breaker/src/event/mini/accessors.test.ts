import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { admission } from "./accessors.ts";
import { probe, release, success } from "./core.ts";

Deno.test("admission is Some for success, failure or release only", () => {
	// Given: a success or failure value and another
	const held = success({ through: "trial", generation: 5 });
	const other = probe();

	// When: each is read for its admission
	const some = admission(held);
	const none = admission(other);

	// Then: only the success or failure value has it
	assertEquals(unwrap(some), { through: "trial", generation: 5 });

	assert(isNone(none));

	assertEquals(
		unwrap(admission(release({ through: "trial", generation: 2 }))),
		{
			through: "trial",
			generation: 2,
		},
	);
});
