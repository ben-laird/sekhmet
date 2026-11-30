import {
	assert,
	assertEquals,
	assertFalse,
	assertStrictEquals,
} from "@std/assert";
import { Panic } from "@/src/mini/core.ts";
import { PanicMetadataRegistry } from "@/src/mini/registry.ts";

const makePanic = (message: string): Panic<null> =>
	new Panic({ message, cause: null });

Deno.test("PanicMetadataRegistry starts empty", () => {
	// Given: a new registry
	const registry = new PanicMetadataRegistry(() => 0);

	// When: inspecting it
	const { size } = registry;

	// Then: it holds nothing
	assertEquals(size, 0, "a new registry should hold no entries");

	assertEquals([...registry], [], "a new registry should iterate nothing");
});

Deno.test("PanicMetadataRegistry.set() stores metadata built by the factory", () => {
	// Given: a registry whose factory records the panic message
	/** The panic's message, which the factory records as its metadata. */
	const MESSAGE = "boom";

	const registry = new PanicMetadataRegistry((p) => ({ seen: p.message }));
	const p = makePanic(MESSAGE);

	// When: registering the panic
	const returned = registry.set(p);

	// Then: set chains and the metadata is retrievable
	assertStrictEquals(
		returned,
		registry,
		"set() should return the registry, so calls chain",
	);

	assert(registry.has(p), "a set panic should be registered");

	assertEquals(
		registry.get(p),
		{ seen: MESSAGE },
		"a set panic's metadata should be what the factory built for it",
	);

	assertEquals(registry.size, 1, "one set panic should make one entry");
});

Deno.test("PanicMetadataRegistry.get() is undefined for unregistered panics", () => {
	// Given: an empty registry
	const registry = new PanicMetadataRegistry(() => 1);

	// When: looking up an unknown panic
	const subject = registry.get(makePanic("m"));

	// Then: nothing is found
	assertEquals(
		subject,
		undefined,
		"an unregistered panic should have no metadata",
	);
});

Deno.test("PanicMetadataRegistry.set() rebuilds metadata on re-registration", () => {
	// Given: a factory that counts invocations
	/** The factory's count after the second registration rebuilds it. */
	const SECOND_BUILD = 2;

	let calls = 0;
	const registry = new PanicMetadataRegistry(() => ++calls);
	const p = makePanic("m");

	// When: registering the same panic twice
	registry.set(p).set(p);

	// Then: metadata is replaced, and only one entry exists
	assertEquals(
		registry.get(p),
		SECOND_BUILD,
		"re-registering a panic should replace its metadata with a rebuilt one",
	);

	assertEquals(
		registry.size,
		1,
		"re-registering a panic should keep a single entry",
	);
});

Deno.test("PanicMetadataRegistry.getOrInsert() is idempotent", () => {
	// Given: a factory that counts invocations
	let calls = 0;
	const registry = new PanicMetadataRegistry(() => ++calls);
	const p = makePanic("m");

	// When: calling getOrInsert twice
	const first = registry.getOrInsert(p);
	const second = registry.getOrInsert(p);

	// Then: the factory ran once and both calls see the same metadata
	assertEquals(
		first,
		1,
		"the first getOrInsert should insert the factory's first build",
	);

	assertEquals(
		second,
		1,
		"the second getOrInsert should see the metadata already inserted",
	);

	assertEquals(calls, 1, "the factory should run only once");
});

Deno.test("PanicMetadataRegistry keys panics by id, not by message", () => {
	// Given: two panics with identical sources
	/** The message both panics share. */
	const MESSAGE = "same";

	const registry = new PanicMetadataRegistry((p) => p.id);
	const a = makePanic(MESSAGE);
	const b = makePanic(MESSAGE);

	// When: registering only one
	registry.set(a);

	// Then: the other is not considered registered
	assert(registry.has(a), "the registered panic should be registered");

	assertFalse(
		registry.has(b),
		"a panic with the same message but its own id should not be registered",
	);
});

Deno.test("PanicMetadataRegistry.delete() removes a single entry", async (t) => {
	await t.step("registered panic", () => {
		// Given: a registry with two panics
		const registry = new PanicMetadataRegistry(() => 0);
		const a = makePanic("a");
		const b = makePanic("b");
		registry.set(a).set(b);

		// When: deleting one
		const deleted = registry.delete(a);

		// Then: it reports success and only the other remains
		assert(deleted, "deleting a registered panic should report success");

		assertFalse(registry.has(a), "the deleted panic should be gone");

		assert(registry.has(b), "the other panic should stay registered");

		assertEquals(
			registry.size,
			1,
			"only the other panic's entry should remain",
		);
	});

	await t.step("unregistered panic", () => {
		// Given: an empty registry
		const registry = new PanicMetadataRegistry(() => 0);

		// When: deleting an unknown panic
		const deleted = registry.delete(makePanic("m"));

		// Then: it reports nothing removed
		assertFalse(
			deleted,
			"deleting an unregistered panic should report nothing removed",
		);
	});
});

Deno.test("PanicMetadataRegistry.clear() removes every entry", () => {
	// Given: a registry with entries
	const registry = new PanicMetadataRegistry(() => 0);
	registry.set(makePanic("a")).set(makePanic("b"));

	// When: clearing it
	registry.clear();

	// Then: it is empty
	assertEquals(registry.size, 0, "a cleared registry should hold no entries");
});

Deno.test("PanicMetadataRegistry iterates [id, metadata] pairs in insertion order", () => {
	// Given: a registry with two panics
	/** The first panic's message, and so its metadata. */
	const FIRST = "a";

	/** The second panic's message, and so its metadata. */
	const SECOND = "b";

	const registry = new PanicMetadataRegistry((p) => p.message);
	const a = makePanic(FIRST);
	const b = makePanic(SECOND);
	registry.set(a).set(b);

	// When: iterating via entries() and the iterator protocol
	const viaEntries = [...registry.entries()];
	const viaIterator = [...registry];

	// Then: both yield the same pairs in order
	const expected: [string, string][] = [
		[a.id, FIRST],
		[b.id, SECOND],
	];

	assertEquals(
		viaEntries,
		expected,
		"entries() should yield [id, metadata] pairs in insertion order",
	);

	assertEquals(
		viaIterator,
		expected,
		"iterating the registry should yield the same pairs as entries()",
	);
});

Deno.test("PanicMetadataRegistry.getOrInsert() keeps undefined metadata", () => {
	// Given: a factory that returns undefined and counts invocations
	let calls = 0;
	const registry = new PanicMetadataRegistry(() => {
		calls++;
		return undefined;
	});
	const p = makePanic("m");

	// When: calling getOrInsert twice
	registry.getOrInsert(p);
	registry.getOrInsert(p);

	// Then: the stored undefined counts as registered, so the factory ran once
	assert(
		registry.has(p),
		"a panic with undefined metadata should be registered",
	);

	assertEquals(
		calls,
		1,
		"the factory should run once, since a stored undefined counts as present",
	);
});
