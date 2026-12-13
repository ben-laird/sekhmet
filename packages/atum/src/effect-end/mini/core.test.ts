/**
 * `EffectEnd`: its constructors, predicates, accessor and unwraps, which
 * tell an effect that was disposed from one whose body panicked.
 */

import { Enum, match, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { panicked } from "./accessors.ts";
import { Disposed, EffectEnd, Panicked } from "./core.ts";
import { isDisposed, isPanicked, isPanickedAnd } from "./predicates.ts";
import { expectPanicked, unwrapPanicked } from "./unwrap.ts";

/** The payload a panicking effect ends with. */
const BOOM = "boom";

Deno.test("each constructor builds its variant of EffectEnd", () => {
	// Given: one end of each kind
	const ends = [Disposed(), Panicked(BOOM)];

	// When: their kinds are read
	const kinds = ends.map((end) => unionKinds(end));

	// Then: each is an EffectEnd and an Enum, of its own kind
	for (const end of ends) {
		assertInstanceOf(end, EffectEnd, "each constructor should build an end");

		assertInstanceOf(end, Enum, "each EffectEnd should be an Enum");
	}

	assertEquals(
		kinds,
		["Disposed", "Panicked"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates hold for their own variant only", () => {
	// Given: a Disposed and a Panicked
	const disposed = Disposed();
	const crashed = Panicked(BOOM);

	// When: each predicate tests both
	const tested = [
		isDisposed(disposed),
		isDisposed(crashed),
		isPanicked(disposed),
		isPanicked(crashed),
	];

	// Then: each holds only for its variant, and isPanickedAnd tests the payload
	assertEquals(
		tested,
		[true, false, false, true],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isPanickedAnd(crashed, (payload) => payload === BOOM),
		true,
		"isPanickedAnd should hold when the payload passes",
	);

	assertEquals(
		isPanickedAnd(disposed, () => true),
		false,
		"isPanickedAnd should fail on a Disposed end",
	);
});

Deno.test("panicked reads a Panicked end's payload only", () => {
	// Given: a Disposed and a Panicked
	const disposed = Disposed();
	const crashed = Panicked(BOOM);

	// When: each is read
	const read = [panicked(crashed), panicked(disposed)];

	// Then: only the Panicked end has a payload
	assertEquals(
		read[0],
		Some(BOOM),
		"panicked should read a Panicked end's payload",
	);

	assertEquals(
		read[1] !== undefined && isNone(read[1]),
		true,
		"panicked should read nothing from a Disposed end",
	);
});

Deno.test("the unwraps take a Panicked end's payload, or panic", () => {
	// Given: a Disposed and a Panicked
	const disposed = Disposed();
	const crashed = Panicked(BOOM);

	// When: the Panicked end is unwrapped
	const taken = unwrapPanicked(crashed);

	// Then: it gives the payload, and a Disposed end panics
	assertEquals(taken, BOOM, "unwrapPanicked should take the payload");

	assertThrows(
		() => expectPanicked(disposed, "a crash"),
		Panic,
		"a crash",
		"expectPanicked should panic with its message on a Disposed end",
	);
});

Deno.test("match runs the end's own arm", () => {
	// Given: arms for both variants
	const describe = (end: EffectEnd): string => {
		return match(end)({
			Disposed: () => "disposed",
			Panicked: (payload) => `panicked: ${String(payload)}`,
		});
	};

	// When: each kind is described
	const described = [Disposed(), Panicked(BOOM)].map(describe);

	// Then: each ran its own arm
	assertEquals(
		described,
		["disposed", `panicked: ${BOOM}`],
		"match should run each end's own arm",
	);
});
