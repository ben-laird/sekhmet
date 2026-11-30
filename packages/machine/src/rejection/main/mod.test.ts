/** The main Rejection. */

import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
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
	assertInstanceOf(view, Rejection);

	assertInstanceOf(main, mini.Rejection);

	assertEquals(unionKinds(view), "Unhandled");

	assertStrictEquals(Rejection.fromMini(main), main);
});

Deno.test("main Rejection methods read it, and return main values", () => {
	// Given: a main refused rejection
	const rejection = Refused<Lamp>({ state, event, refusal: "burnt out" });

	// When: it is read with its methods
	const why = rejection.refusal();

	// Then: they narrow and read it, and the refusal is a main Option
	assert(rejection.isRefusedAnd(({ refusal }) => refusal === "burnt out"));

	assert(!rejection.isUnhandled() && !rejection.isStale());

	assertStrictEquals(rejection.rejectedState(), state);

	assertStrictEquals(rejection.rejectedEvent(), event);

	assertInstanceOf(why, Option);

	assertEquals(why.unwrap(), "burnt out");
});
