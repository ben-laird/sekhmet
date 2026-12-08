/** The main Rejection. */

import { Enum, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import { Option } from "@sekhmet/enum/option";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import type { Spec } from "@/src/spec.ts";
import * as mini from "../mini/mod.ts";
import { Refused, Rejection } from "./mod.ts";

type Lamp = Spec<
	Split<{ On: []; Off: [] }>,
	Split<{ toggle: [] }>,
	{ On: "toggle"; Off: "toggle" },
	"burnt out"
>;

const state = new Enum<Lamp["state"]>("Off");
const event = new Enum<Lamp["event"]>("toggle");

Deno.test("main Rejection is a mini one, and fromMini views a mini one", () => {
	// Given: a mini rejection, its main view, and a main rejection
	const miniRejection = mini.Unhandled<Lamp>({ state, event });
	const view = Rejection.fromMini(miniRejection);
	const main = Refused<Lamp>({ state, event, refusal: "burnt out" });

	// When: each is checked against both classes

	// Then: both are main and mini, and a main rejection views as itself
	assertInstanceOf(
		view,
		Rejection,
		"fromMini should view a mini rejection as a main one",
	);

	assertInstanceOf(
		main,
		mini.Rejection,
		"a main rejection should also be a mini one",
	);

	assertEquals(
		enumMini.unionKinds(view),
		"Unhandled",
		"the main view should keep the mini rejection's variant",
	);

	assertStrictEquals(
		Rejection.fromMini(main),
		main,
		"fromMini should return a main rejection unchanged",
	);
});

Deno.test("main Rejection methods read it, and return main values", () => {
	// Given: a main refused rejection
	/** Why the lamp refused. */
	const REFUSAL = "burnt out";

	const rejection = Refused<Lamp>({ state, event, refusal: REFUSAL });

	// When: it is read with its methods
	const why = rejection.refused();

	// Then: they narrow and read it, and its payload is a main Option
	assert(
		rejection.isRefusedAnd(({ refusal }) => refusal === REFUSAL),
		"a Refused rejection should be refused, with its refusal",
	);

	assert(
		!rejection.isUnhandled() && !rejection.isStale(),
		"a Refused rejection should be neither Unhandled nor Stale",
	);

	assertStrictEquals(
		rejection.rejectedState(),
		state,
		"the rejection should name the very snapshot that rejected it",
	);

	assertStrictEquals(
		rejection.rejectedEvent(),
		event,
		"the rejection should name the very event it rejected",
	);

	assertInstanceOf(why, Option, "the Refused payload should be a main Option");

	assertEquals(
		why.unwrap().refusal,
		REFUSAL,
		"the refusal should hold why the handler refused",
	);
});
