/** The main Attempt, in method form. */

import { Option } from "@sekhmet/enum/option";
import { Result } from "@sekhmet/enum/result";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as mini from "../mini/mod.ts";
import { AlreadyHandled, Attempt, Failed, Handled, Panicked } from "./mod.ts";

Deno.test("main Attempt is a mini one, and fromMini views a mini one", () => {
	// Given: a mini attempt and a main one
	const fromMini = Attempt.fromMini(mini.Handled(1));
	const main = Handled(1);

	// When: each is checked against both classes

	// Then: both are main and mini, so either API accepts them
	assertInstanceOf(
		fromMini,
		Attempt,
		"fromMini should view a mini attempt as a main one",
	);

	assertInstanceOf(
		main,
		mini.Attempt,
		"a main attempt should also be a mini one",
	);

	assertEquals(
		mini.isHandled(main),
		true,
		"the mini API should accept a main attempt",
	);

	assertEquals(
		fromMini.isHandled(),
		true,
		"the main view should answer through its methods",
	);
});

Deno.test("methods chain, and convert to main Option and Result", () => {
	// Given: one attempt of each variant
	/** The error the failed recovery reported; its length is the mapped error. */
	const OFFLINE = "offline";

	/** The residue the Handled attempt holds. */
	const REPAIRED = 2;

	/** The residue to fall back to. */
	const FALLBACK = 0;

	const failed: Attempt<number, string> = Failed(OFFLINE);

	// When: chaining methods on them
	const residue = AlreadyHandled(1)
		.map((n) => n + 1)
		.residue();
	// {}
	const error = failed.mapFailed((e) => e.length).failed();
	const result = Handled(REPAIRED).toResult();

	// Then: the readers return main classes, so chaining continues
	assertInstanceOf(residue, Option, "residue() should return a main Option");

	assertInstanceOf(result, Result, "toResult() should return a main Result");

	assertEquals(
		residue.unwrap(),
		2,
		"map should have mapped the AlreadyHandled residue before it was read",
	);

	assertEquals(
		error.unwrap(),
		OFFLINE.length,
		"mapFailed should have mapped the Failed error before it was read",
	);

	assertEquals(
		result.unwrap(),
		REPAIRED,
		"toResult() should hold a Handled attempt's residue as Ok",
	);

	assertEquals(
		failed.unwrapOr(FALLBACK),
		FALLBACK,
		"unwrapOr() should give the fallback for a Failed attempt",
	);

	assertEquals(
		failed.isResolved(),
		false,
		"a Failed attempt should not count as resolved",
	);
});

Deno.test("alreadyHandled() and handled() read main Options of their own variant", () => {
	// Given: an attempt of each handled variant
	/** The residue both attempts hold. */
	const PORT = 8080;

	const earlier = AlreadyHandled<number, string>(PORT);
	const repaired = Handled<number, string>(PORT);

	// When: reading each with both accessors
	const fromEarlier = [earlier.alreadyHandled(), earlier.handled()];
	const fromRepaired = [repaired.alreadyHandled(), repaired.handled()];

	// Then: each is a main Option, Some only for its own variant
	assertInstanceOf(
		fromEarlier[0],
		Option,
		"alreadyHandled() should return a main Option",
	);

	assertEquals(
		fromEarlier.map((read) => read.isSome()),
		[true, false],
		"an AlreadyHandled attempt should read only through alreadyHandled()",
	);

	assertEquals(
		fromRepaired.map((read) => read.unwrapOr(0)),
		[0, PORT],
		"a Handled attempt should read its residue only through handled()",
	);
});

Deno.test("main …And methods keep a narrowed attempt in their false branch", () => {
	// Given: a main attempt already narrowed to AlreadyHandled
	/** The port the attempt holds, above {@linkcode PRIVILEGED_PORT_LIMIT}. */
	const PORT = 8080;

	/** The port the failing predicate must stay under. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const already: Attempt<number, string> = AlreadyHandled(PORT);

	assert(
		already.isAlreadyHandled(),
		"the attempt should narrow to AlreadyHandled",
	);

	// When: isAlreadyHandledAnd's predicate fails on it

	// Then: the false branch still holds the narrowed attempt, not never
	if (!already.isAlreadyHandledAnd((port) => port < PRIVILEGED_PORT_LIMIT)) {
		// @ts-expect-error: the narrowed attempt isn't collapsed to never
		const _gone: never = already;

		assertEquals(
			already.unwrap(),
			PORT,
			"the false branch should still read the narrowed attempt's residue",
		);
	} else {
		assert(false, "8080 shouldn't pass as a low port");
	}
});

Deno.test("main Panicked chains its predicates and converts to a main Outcome", () => {
	// Given: a main panicked attempt
	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);

	// When: reading it through its methods
	const outcome = broken.map((port) => port + 1).toOutcome();

	// Then: it is Panicked throughout, and the outcome is main
	assert(broken.isPanicked(), "a Panicked attempt should answer isPanicked");

	assertEquals(
		broken.isResolved(),
		false,
		"a Panicked attempt should not count as resolved",
	);

	assertInstanceOf(
		outcome,
		Outcome,
		"toOutcome() should return a main Outcome",
	);

	assertStrictEquals(
		outcome.unwrapPanicked(),
		bug,
		"map should pass the panic through, so the Outcome holds the payload",
	);

	assertEquals(
		broken.panicked().unwrap(),
		bug,
		"panicked() should read the payload",
	);
});

Deno.test("unwrapOr and unwrapOrElse infer the residue from the fallback too", () => {
	// Given: a failed attempt, whose residue nothing has fixed yet
	/** The port to fall back to. */
	const FALLBACK: number = 8080;

	const failed = Failed("offline");

	// When: unwrapping it with a fallback
	const port = failed.unwrapOr(FALLBACK);
	const computed = failed.unwrapOrElse((error) => error.length + FALLBACK);

	// Then: the residue is the fallback's, where main used to reject it
	assertType<IsExact<typeof port, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);

	assertEquals(port, FALLBACK, "a failed attempt should yield the fallback");
});

Deno.test("unwrapOr and unwrapOrElse reject an unrelated fallback", () => {
	// Given: an attempt that yields a port
	const attempt = Failed<number, string>("offline");

	// When: falling back to a string, or reading another error, is written
	const misuses = [
		// @ts-expect-error: a string and a number don't join
		(): unknown => attempt.unwrapOr("none"),
		// @ts-expect-error: a string and a number don't join
		(): unknown => attempt.unwrapOrElse(() => "none"),
		// @ts-expect-error: the error is a string, not a number
		(): unknown => attempt.unwrapOrElse((error: number) => error),
	];

	// Then: none type-checks, in mini as in main
	// @ts-expect-error: a string and a number don't join
	const miniMisuse = (): unknown => mini.unwrapOr(attempt, "none");

	assertEquals(
		[...misuses, miniMisuse].map((misuse) => typeof misuse),
		["function", "function", "function", "function"],
		"the misuses should only be written, never run",
	);
});

Deno.test("unwrapOr and unwrapOrElse take a conditional's arms", () => {
	// Given: a helper whose arms are each variant
	/** The port the handled arm yields. */
	const PORT = 8080;

	const arms = (end: "handled" | "already" | "failed" | "panicked") => {
		if (end === "handled") return Handled(PORT);
		if (end === "already") return AlreadyHandled(PORT);

		return end === "failed" ? Failed("offline") : Panicked("bug");
	};

	// When: unwrapping an arm
	const port = arms("failed").unwrapOr(PORT);
	const computed = arms("failed").unwrapOrElse((error) => error.length);

	// Then: the residue is what the arms and the fallback share
	assertType<IsExact<typeof port, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);

	assertEquals(port, PORT, "the failed arm should yield the fallback");

	// When: the arms' residues are unrelated
	const pick = (named: boolean) => {
		return named ? Handled<string, string>("a") : Handled<number, string>(1);
	};
	// @ts-expect-error: the residue can't be both a string and a number
	const misuse = (): unknown => pick(true).unwrapOr(1);

	// Then: no fallback fits, as before
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("a narrowed attempt infers its residue from what it holds", () => {
	// Given: an attempt that may have ended in any way
	/** The port to fall back to. */
	const FALLBACK: number = 8080;

	const attempt: Attempt<number, string> = Failed<number, string>("offline");

	// When: unwrapping it where it is known to have failed
	assert(attempt.isFailed(), "the attempt should have failed");
	const port = attempt.unwrapOr(FALLBACK);
	const computed = attempt.unwrapOrElse((error) => error.length);

	// Then: it has no residue of its own, so the fallback decides it, not the
	// error the variant holds
	assertType<IsExact<typeof port, number>>(true);
	assertType<IsExact<typeof computed, number>>(true);

	assertEquals(port, FALLBACK, "the failed attempt should yield the fallback");
});

Deno.test("an attempt narrowed to a residue rejects an unrelated fallback", () => {
	// Given: an attempt that may have ended in any way
	const unwrapEach = (attempt: Attempt<number, string>): unknown[] => {
		// When: unwrapping it where its variant is known
		if (attempt.isResolved()) {
			const port = attempt.unwrapOr(0);
			assertType<IsExact<typeof port, number>>(true);
		}
		if (attempt.isHandled()) {
			// @ts-expect-error: a handled attempt holds a number, not a string
			return [(): unknown => attempt.unwrapOr("none")];
		}
		if (attempt.isPanicked()) {
			const named = attempt.unwrapOr(String(attempt));
			assertType<IsExact<typeof named, string>>(true);
		}

		return [];
	};

	// Then: a residue it holds decides the type, and a panic leaves it open
	assertEquals(
		unwrapEach(Failed("offline")),
		[],
		"a failed attempt should match no narrowing here",
	);
});

Deno.test("unwrapOr and unwrapOrElse take the residue as a type argument", () => {
	// Given: an attempt that yields a port
	const attempt = Failed<number, string>("offline");

	// When: naming a residue wider than its own
	const port = attempt.unwrapOr<number | null>(null);
	const named = attempt.unwrapOrElse<number | string>((error) => error);
	// @ts-expect-error: a port isn't a string
	const misuse = (): unknown => attempt.unwrapOr<string>("none");

	// Then: the fallback may be anything that fits
	assertType<IsExact<typeof port, number | null>>(true);
	assertType<IsExact<typeof named, number | string>>(true);

	assertEquals(port, null, "a failed attempt should yield the fallback");

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("a fallback keeps a residue of literals, and widens a discriminated union's", () => {
	// Given: attempts that yield a literal, and one case of a union
	type Case = { readonly kind: "file" } | { readonly kind: "remote" };
	const mode = Failed<"dev" | "prod", string>("offline");
	const source = Failed<Case, string>("offline");

	// When: falling back to one literal, and to a fresh case
	const chosen = mode.unwrapOr("dev");
	const widened = source.unwrapOr({ kind: "file" });
	const annotated: Case = source.unwrapOr({ kind: "file" });
	const named = source.unwrapOr<Case>({ kind: "file" });

	// Then: the literals stay, and the fresh object widens the union, unless an
	// annotation or a type argument says otherwise
	assertType<IsExact<typeof chosen, "dev" | "prod">>(true);
	assertType<IsExact<typeof widened, { kind: string }>>(true);
	assertType<IsExact<typeof named, Case>>(true);

	assertEquals(annotated, named, "both should be the fallback");

	// Then: mini infers the same
	const miniWidened = mini.unwrapOr(source, { kind: "file" });
	assertType<IsExact<typeof miniWidened, { kind: string }>>(true);
});
