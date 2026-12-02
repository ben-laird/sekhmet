/**
 * A TypeScript bug, not a promise: in un-annotated generic code, a step of the
 * wrong type can compile on a `Result` whose type is a union with a type
 * parameter in it (`Result<T | null, E>`), once a right step was checked off
 * the same receiver (microsoft/TypeScript#65752, sekhmet #285). Mini's
 * functions accept it too, and so did main before #250. When `deno check`
 * rejects the step below, the bug is fixed: delete this file, and the bug's
 * passages in `docs/decisions/enum.md` and the package's `docs/concepts.md`.
 */

import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as mini from "../mini/mod.ts";
import { Err, Ok, type Result } from "./mod.ts";

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A nullable receiver, and two fallbacks, one of which gives a `U`. */
interface Fallbacks<T, U, E> {
	/** The receiver */
	readonly result: Result<T | null, E>;
	/** The fallback that fits */
	readonly next: () => Result<T, E>;
	/** The fallback that doesn't */
	readonly other: () => Result<U, E>;
}

Deno.test("TypeScript bug #65752: a wrong fallback compiles on a nullable receiver after a right one", () => {
	// Given: two fallbacks off one nullable receiver, the right one first, in
	// main and in mini
	const inMain = <T, U, E>({ result, next, other }: Fallbacks<T, U, E>) => {
		const first = result.orElse(next);
		const second = result.orElse(other);

		return { first, second };
	};
	const inMini = <T, U, E>({ result, next, other }: Fallbacks<T, U, E>) => {
		const first = mini.orElse(result, next);
		const second = mini.orElse(result, other);

		return { first, second };
	};

	// When: the wrong ones are called with a number's receiver and a string
	const fallbacks: Fallbacks<number, string, NotFound> = {
		result: Err(new NotFound()),
		next: () => Ok(1),
		other: () => Ok("text"),
	};
	const fromMain = inMain(fallbacks).second;
	const fromMini = inMini(fallbacks).second;

	// Then: each is typed as a number, and holds the string
	assertType<IsExact<typeof fromMain, Result<number | null, NotFound>>>(true);
	assertType<IsExact<typeof fromMini, mini.Result<number | null, NotFound>>>(
		true,
	);

	assertEquals(
		[typeof fromMain.unwrap(), typeof mini.unwrap(fromMini)],
		["string", "string"],
		"each wrong value should be held while TypeScript's bug is open",
	);
});
