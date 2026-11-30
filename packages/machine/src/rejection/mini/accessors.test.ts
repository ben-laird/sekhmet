import { Enum, type Split, union, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import type { Spec } from "@/src/spec.ts";
import {
	refusal,
	refused,
	rejectedEvent,
	rejectedState,
	stale,
	unhandled,
} from "./accessors.ts";
import { Refused, type Rejection, Stale, Unhandled } from "./core.ts";

type Lamp = Spec<
	Split<{ On: []; Off: [] }>,
	Split<{ toggle: [] }>,
	{ On: "toggle"; Off: "toggle" },
	"burnt out"
>;

const state = new Enum<Lamp["state"]>("Off");
const event = new Enum<Lamp["event"]>("toggle");

Deno.test("every rejection names the state that rejected it and the event", () => {
	// Given: one rejection of each kind
	const rejections: Rejection<Lamp>[] = [
		Unhandled({ state, event }),
		Refused({ state, event, refusal: "burnt out" }),
		Stale({ expected: new Enum("On"), state, event }),
	];

	// When: each is read for its state and event

	// Then: each names the same snapshot and event it was built with
	for (const rejection of rejections) {
		assertStrictEquals(
			rejectedState(rejection),
			state,
			"a rejection should name the very snapshot that rejected it",
		);

		assertStrictEquals(
			rejectedEvent(rejection),
			event,
			"a rejection should name the very event it rejected",
		);

		assertEquals(
			unionKinds(rejectedState(rejection)),
			"Off",
			"the rejecting snapshot should be the Off lamp",
		);
	}
});

Deno.test("refusal is Some only for Refused", () => {
	// Given: a refused and an unhandled rejection
	/** Why the lamp refused. */
	const REFUSAL = "burnt out";

	const refused = Refused<Lamp>({ state, event, refusal: REFUSAL });
	const unhandled = Unhandled<Lamp>({ state, event });

	// When: each is read for its refusal
	const some = refusal(refused);
	const none = refusal(unhandled);

	// Then: only the refused one has it
	assertEquals(
		unwrap(some),
		REFUSAL,
		"a Refused rejection should give its refusal",
	);

	assert(isNone(none), "an Unhandled rejection should have no refusal");
});

Deno.test("unhandled is Some for Unhandled only", () => {
	// Given: an Unhandled value and another
	const held = Unhandled<Lamp>({ state, event });
	const other = Refused<Lamp>({ state, event, refusal: "burnt out" });

	// When: each is read for its unhandled event
	const some = unhandled(held);
	const none = unhandled(other);

	// Then: only the Unhandled value has it
	assertEquals(
		unwrap(some),
		{ state, event },
		"an Unhandled rejection should give its state and event",
	);

	assert(isNone(none), "a Refused rejection should not read as Unhandled");
});

Deno.test("refused is Some for Refused only", () => {
	// Given: a Refused value and another
	/** Why the lamp refused. */
	const REFUSAL = "burnt out";

	const held = Refused<Lamp>({ state, event, refusal: REFUSAL });
	const other = Unhandled<Lamp>({ state, event });

	// When: each is read for its refused event
	const some = refused(held);
	const none = refused(other);

	// Then: only the Refused value has it
	assertEquals(
		unwrap(some),
		{ state, event, refusal: REFUSAL },
		"a Refused rejection should give its state, event and refusal",
	);

	assert(isNone(none), "an Unhandled rejection should not read as Refused");
});

Deno.test("stale is Some for Stale only", () => {
	// Given: a Stale value and another
	const held = Stale<Lamp>({ expected: new Enum("On"), state, event });
	const other = Unhandled<Lamp>({ state, event });

	// When: each is read for its stale event
	const some = stale(held);
	const none = stale(other);

	// Then: only the Stale value has it
	assertEquals(
		unwrap(some),
		union(held),
		"a Stale rejection should give what it names",
	);

	assert(isNone(none), "an Unhandled rejection should not read as Stale");
});
