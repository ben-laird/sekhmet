/**
 * `Signal`: `Next(value)`, then at most one `Ended(outcome)`. `Next` is the
 * primary variant, so the bare names act on it and `Ended`'s are suffixed.
 */

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import * as outcomes from "@sekhmet/panic/outcome/mini";
import { isPanicked, Ok, Panicked } from "@sekhmet/panic/outcome/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Done, type Ending } from "@/src/ending/mini/core.ts";
import { ended } from "./accessors.ts";
import { Ended, Next, Signal } from "./core.ts";
import { match } from "./match.ts";
import { isEnded, isEndedAnd, isNext, isNextAnd } from "./predicates.ts";
import { inspect, inspectEnded, map, mapEnded } from "./transform.ts";
import {
	expect,
	expectEnded,
	unwrap,
	unwrapEnded,
	unwrapOr,
	unwrapOrElse,
} from "./unwrap.ts";

/** The value the `Next` signals in these tests carry. */
const VALUE = 21;

/** What a fallback gives for an end. */
const FALLBACK = 0;

/** A clean end: the producer finished. */
function finished(): Signal<number> {
	return Ended(Ok(Done()));
}

Deno.test("each constructor builds its variant of Signal", () => {
	// Given: one signal of each kind
	const signals = [Next(VALUE), finished()];

	// When: their kinds are read
	const kinds = signals.map((signal) => unionKinds(signal));

	// Then: each is a Signal and an Enum, of its own kind
	for (const signal of signals) {
		assertInstanceOf(signal, Signal, "each constructor should build a Signal");

		assertInstanceOf(signal, Enum, "each Signal should be an Enum");
	}

	assertEquals(kinds, ["Next", "Ended"], "each constructor builds its own");
});

Deno.test("a signal is covariant, and its end is an Ending by default", () => {
	// Given: a signal of a narrow value type
	const narrow: Signal<"a"> = Next("a");

	// When: it is widened
	const wide: Signal<string, Ending> = narrow;

	// Then: it still is the same signal, and Ended infers its end from the outcome
	assertEquals(wide, narrow, "widening should keep the signal");

	assertType<IsExact<ReturnType<typeof finished>, Signal<number, Ending>>>(
		true,
	);
});

Deno.test("the predicates tell Next from Ended, and test what they hold", () => {
	// Given: a value and an end
	const next = Next(VALUE);
	const end = finished();

	// When: each predicate tests both
	const tested = [isNext(next), isNext(end), isEnded(next), isEnded(end)];

	// Then: each holds only for its variant, and the …And forms test the payload
	assertEquals(
		tested,
		[true, false, false, true],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isNextAnd(next, (n) => n === VALUE),
		true,
		"isNextAnd should test the value",
	);

	assertEquals(
		isEndedAnd(end, isPanicked),
		false,
		"isEndedAnd should test the outcome",
	);
});

Deno.test("ended reads the outcome; there is no next accessor", () => {
	// Given: a value and an end
	const next = Next(VALUE);
	const end = finished();

	// When: their ends are read
	const read = ended(end);

	// Then: only the end holds an outcome
	assertEquals(read, Some(Ok(Done())), "ended should read the outcome");

	assertEquals(isNone(ended(next)), true, "a value should hold no outcome");
});

Deno.test("map and inspect act on a value; mapEnded and inspectEnded on the end", () => {
	// Given: a value and an end
	const next = Next(VALUE);
	const end = finished();
	const seen: string[] = [];

	// When: each is mapped and inspected both ways
	const doubled = map(next, (n) => n * 2);
	const counted = mapEnded(end, (outcome) => outcomes.map(outcome, () => 1));
	inspect(next, () => void seen.push("value"));
	inspect(end, () => void seen.push("value of an end"));
	inspectEnded(end, () => void seen.push("end"));
	inspectEnded(next, () => void seen.push("end of a value"));

	// Then: each acted on its own variant and passed the other through
	assertEquals(doubled, Next(VALUE * 2), "map should map the value");

	assertEquals(
		map(end, (n) => n * 2),
		end,
		"map should pass an end through",
	);

	assertEquals(counted, Ended(Ok(1)), "mapEnded should map the outcome");

	assertEquals(
		mapEnded(next, (outcome) => outcome),
		next,
		"mapEnded should pass a value through",
	);

	assertEquals(seen, ["value", "end"], "each inspect should see its variant");
});

Deno.test("the unwraps take a value, with fallbacks, and the end's outcome", () => {
	// Given: a value and an end
	const next = Next(VALUE);
	const end = finished();

	// When: they are unwrapped
	const value = unwrap(next);

	// Then: the bare unwraps take the value, the Ended ones the outcome
	assertEquals(value, VALUE, "unwrap should take the value");

	assertEquals(expect(next, "a value"), VALUE, "expect should take the value");

	assertEquals(unwrapOr(end, FALLBACK), FALLBACK, "an end gives the fallback");

	assertEquals(
		unwrapOrElse(end, () => FALLBACK),
		FALLBACK,
		"an end computes the fallback",
	);

	assertEquals(unwrapEnded(end), Ok(Done()), "unwrapEnded takes the outcome");

	assertThrows(
		() => unwrap(end),
		Panic,
		undefined,
		"unwrap should panic on an end",
	);

	assertThrows(
		() => expectEnded(next, "an end"),
		Panic,
		"an end",
		"expectEnded should panic with its message on a value",
	);
});

Deno.test("match runs the signal's own arm", () => {
	// Given: arms for both variants
	const describe = (signal: Signal<number>): string => {
		return match(signal)({
			Next: (value) => `next ${value}`,
			Ended: (outcome) => (isPanicked(outcome) ? "bug" : "ended"),
		});
	};

	// When: a value, an end and a panic are described
	const described = [Next(1), finished(), Ended(Panicked("bug"))].map(describe);

	// Then: each ran its own arm
	assertEquals(
		described,
		["next 1", "ended", "bug"],
		"match should run each signal's own arm",
	);
});
