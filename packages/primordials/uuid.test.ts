/**
 * The private generator of a panic's id: version 4 UUIDs, each its own.
 */
import { assertEquals, assertMatch } from "@std/assert";
import { randomUuid } from "./uuid.ts";

Deno.test("randomUuid() returns an RFC 4122 version 4 UUID", () => {
	// Given/When: many generated IDs
	/** How many IDs to generate, enough to see every random nibble vary. */
	const SAMPLE_SIZE = 1000;

	/** An RFC 4122 version 4 UUID: the version nibble 4 and the variant bits 10. */
	const V4 =
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

	const ids = Array.from({ length: SAMPLE_SIZE }, randomUuid);

	// Then: each has the v4 version nibble and the RFC 4122 variant bits
	for (const id of ids) {
		assertMatch(id, V4, "every generated ID should be an RFC 4122 v4 UUID");
	}
});

Deno.test("randomUuid() returns distinct IDs", () => {
	// Given/When: many generated IDs
	/** How many IDs to generate, enough that a repeat would show. */
	const SAMPLE_SIZE = 1000;

	const ids = Array.from({ length: SAMPLE_SIZE }, randomUuid);

	// Then: no two are equal
	assertEquals(
		new Set(ids).size,
		ids.length,
		"no two generated IDs should be equal",
	);
});
