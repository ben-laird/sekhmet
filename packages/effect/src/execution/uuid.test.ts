import { assertEquals, assertMatch } from "@std/assert";
import { randomUuid } from "./uuid.ts";

Deno.test("randomUuid() returns an RFC 4122 version 4 UUID", () => {
	// Given: the shape of a version 4 UUID, and a sample size
	/** An RFC 4122 v4 UUID: version nibble 4, variant bits 10xx. */
	const V4 =
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

	/** How many IDs to generate. */
	const SAMPLE_SIZE = 1000;

	// When: many IDs are generated
	const ids = Array.from({ length: SAMPLE_SIZE }, randomUuid);

	// Then: each has the v4 version nibble and the RFC 4122 variant bits
	for (const id of ids) {
		assertMatch(id, V4, "every generated ID should be a version 4 UUID");
	}
});

Deno.test("randomUuid() returns distinct IDs", () => {
	// Given: a sample size
	/** How many IDs to generate. */
	const SAMPLE_SIZE = 1000;

	// When: many IDs are generated
	const ids = Array.from({ length: SAMPLE_SIZE }, randomUuid);

	// Then: no two are equal
	assertEquals(
		new Set(ids).size,
		ids.length,
		"no two generated IDs should be equal",
	);
});
