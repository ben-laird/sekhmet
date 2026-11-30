import { Enum, type Split, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import type { Spec } from "@/src/spec.ts";
import { Refused, Rejection, Stale, Unhandled } from "./core.ts";

type Lamp = Spec<
	Split<{ On: []; Off: [] }>,
	Split<{ toggle: [] }>,
	{ On: "toggle"; Off: "toggle" },
	"burnt out"
>;

Deno.test("each constructor builds its variant of Rejection", () => {
	// Given: a snapshot and an event
	/** Why the lamp refuses to toggle. */
	const REFUSAL = "burnt out";

	const state = new Enum<Lamp["state"]>("Off");
	const event = new Enum<Lamp["event"]>("toggle");

	// When: one rejection of each kind is built
	const refused = Refused<Lamp>({ state, event, refusal: REFUSAL });
	const rejections = [
		Unhandled<Lamp>({ state, event }),
		refused,
		Stale<Lamp>({ expected: new Enum("On"), state, event }),
	];

	// Then: each is a Rejection, with its kind and what it names
	for (const rejection of rejections) {
		assertInstanceOf(
			rejection,
			Rejection,
			"every constructor should build a Rejection",
		);

		assertInstanceOf(rejection, Enum, "every rejection should be an enum");
	}

	assertEquals(
		rejections.map((rejection) => unionKinds(rejection)),
		["Unhandled", "Refused", "Stale"],
		"each constructor should build its own variant",
	);

	assertEquals(
		union(refused),
		{
			state,
			event,
			refusal: REFUSAL,
		},
		"a Refused rejection should name its state, event and refusal",
	);
});

Deno.test("a Rejection is covariant in its spec", () => {
	// Given: a rejection over a spec whose refusal is narrow
	type Loose = Spec<
		Split<{ On: []; Off: [] }>,
		Split<{ toggle: [] }>,
		{ On: "toggle"; Off: "toggle" },
		string
	>;
	const narrow = Refused<Lamp>({
		state: new Enum("Off"),
		event: new Enum("toggle"),
		refusal: "burnt out",
	});

	// When: it is widened, and a wide one narrowed (never run)
	const wide: Rejection<Loose> = narrow;
	const misuse = (): void => {
		// @ts-expect-error: narrowing the spec is rejected
		const _narrowed: Rejection<Lamp> = wide;
	};

	// Then: only the widening type-checks
	assertEquals(
		unionKinds(wide),
		"Refused",
		"a widened rejection should keep its variant",
	);

	assert(
		typeof misuse === "function",
		"the narrowing misuse should only be compiled, never run",
	);
});
