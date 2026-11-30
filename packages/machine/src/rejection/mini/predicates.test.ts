import { Enum, type Split, union, unionKinds } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Spec } from "@/src/spec.ts";
import { Refused, type Rejection, Stale, Unhandled } from "./core.ts";
import {
	isRefused,
	isRefusedAnd,
	isStale,
	isStaleAnd,
	isUnhandled,
	isUnhandledAnd,
} from "./predicates.ts";

type Lamp = Spec<
	Split<{ On: []; Off: [] }>,
	Split<{ toggle: [] }>,
	{ On: "toggle"; Off: "toggle" },
	"burnt out"
>;

const state = new Enum<Lamp["state"]>("Off");
const event = new Enum<Lamp["event"]>("toggle");
const rejections: Rejection<Lamp>[] = [
	Unhandled({ state, event }),
	Refused({ state, event, refusal: "burnt out" }),
	Stale({ expected: new Enum("On"), state, event }),
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one rejection of each kind

	// When: each predicate tests every rejection
	const table = [isUnhandled, isRefused, isStale].map((is) => {
		return rejections.map((rejection) => is(rejection));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold for its own kind and no other",
	);
});

Deno.test("a predicate narrows to what the variant names", () => {
	// Given: a refused rejection, typed as any rejection
	/** Why the lamp refused. */
	const REFUSAL = "burnt out";

	const rejection: Rejection<Lamp> = Refused({
		state,
		event,
		refusal: REFUSAL,
	});

	// When: it is narrowed
	assert(isRefused(rejection), "a Refused rejection should be refused");

	// Then: the refusal reads directly
	assertEquals(
		union(rejection).refusal,
		REFUSAL,
		"the narrowed rejection should read its refusal",
	);
});

Deno.test("each …And predicate tests what the variant names too", () => {
	// Given: one rejection of each kind
	/** The refusal the shared Refused rejection carries. */
	const REFUSAL = "burnt out";

	const [unhandled, refused, stale] = rejections;

	assert(
		unhandled && refused && stale,
		"the fixture should hold one rejection of each kind",
	);

	// When: each is tested with a predicate that holds, and one that doesn't

	// Then: only the right kind with a holding predicate passes
	assertEquals(
		[
			isUnhandledAnd(unhandled, (u) => unionKinds(u.state) === "Off"),
			isUnhandledAnd(refused, () => true),
			isRefusedAnd(refused, ({ refusal }) => refusal === REFUSAL),
			isRefusedAnd(refused, ({ event: e }) => unionKinds(e) !== "toggle"),
			isStaleAnd(stale, ({ expected }) => unionKinds(expected) === "On"),
			isStaleAnd(unhandled, () => true),
		],
		[true, false, true, false, true, false],
		"an …And predicate should hold only for its own kind, when its test holds",
	);
});

Deno.test("an …And test on a narrowed rejection keeps its false branch", () => {
	// Given: a rejection already narrowed to Stale
	const rejection: Rejection<Lamp> = Stale({
		expected: new Enum("On"),
		state,
		event,
	});

	assert(isStale(rejection), "a Stale rejection should be stale");

	// When: a failing predicate is tested on it
	const fromOff = isStaleAnd(
		rejection,
		(s) => unionKinds(s.expected) === "Off",
	);

	// Then: it doesn't hold, and the false branch still holds the Stale rejection
	assertEquals(
		fromOff,
		false,
		"a failing test should make the …And predicate false",
	);
	if (!isStaleAnd(rejection, (s) => unionKinds(s.expected) === "Off")) {
		assertType<IsExact<typeof rejection, never>>(false);

		assertEquals(
			unionKinds(union(rejection).expected),
			"On",
			"the false branch should still read the Stale rejection",
		);
	}
});
