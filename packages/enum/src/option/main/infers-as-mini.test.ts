/**
 * What main `Option`'s `or` and `orElse` infer is what mini's functions do
 * (#237): each call below is written through both forms, and compiles only
 * where the two infer the same type. A pair the forms both reject is written
 * twice, each half expected to fail. No call runs: each is a function that is
 * only written.
 */

import { assertEquals } from "@std/assert";
import type { IsExact } from "@std/testing/types";
import * as mini from "../mini/mod.ts";
import { None, type Option, Some } from "./mod.ts";

/** A lookup's error: nothing has the id. */
interface NotFound {
	/** The id looked up */
	readonly id: "a";
}

/** A lookup's error: the caller may not read it. */
interface Denied {
	/** Who asked */
	readonly user: "b";
}

/** A missing file. */
interface Missing {
	/** Where it was looked for */
	readonly path: string;
}

/** A slow file, which has everything {@link Missing} has. */
interface Timeout extends Missing {
	/** How long was waited */
	readonly ms: number;
}

/** A type with a field that a literal may leave out. */
interface Named {
	/** The one it must have */
	readonly id: number;
	/** The one it may leave out */
	readonly name?: string;
}

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

/** The type a call infers, in either form. */
type Inferred<O> = O extends mini.Option<infer T> ? [T] : never;

/**
 * One call through both forms. `same` is a `true` that compiles only where the
 * two infer the same type.
 */
function alike<M, N>({
	same,
}: {
	readonly main: M;
	readonly mini: N;
	readonly same: IsExact<Inferred<M>, Inferred<N>>;
}): boolean {
	return same;
}

Deno.test("or infers as mini's does, whatever the two types are", () => {
	// Given: a receiver and a fallback of each pair of types
	const accepted = [
		// an open receiver, and an open fallback
		(r: Option<never>, o: mini.Option<NotFound>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<NotFound>, o: mini.Option<never>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		// what TypeScript joins: two literals, null, and a type the other fits
		(r: Option<"a">, o: mini.Option<"b">) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<number>, o: mini.Option<null>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<Timeout>, o: mini.Option<Missing>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<Missing>, o: mini.Option<Timeout>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<NotFound>, o: mini.Option<NotFound | Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<Named>, o: mini.Option<{ readonly id: number }>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		// what spreads: any, and an empty Map
		(r: Option<number>, o: mini.Option<Any>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Option<Map<string, number>>) => {
			const o = Some(new Map());

			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
	];

	// Given: unrelated types, which both forms reject
	const rejected = [
		// @ts-expect-error: a number isn't a string
		(r: Option<string>, o: mini.Option<number>) => r.or(o),
		// @ts-expect-error: a number isn't a string
		(r: Option<string>, o: mini.Option<number>) => mini.or(r, o),
		// @ts-expect-error: a Denied isn't a NotFound
		(r: Option<NotFound>, o: mini.Option<Denied>) => r.or(o),
		// @ts-expect-error: a Denied isn't a NotFound
		(r: Option<NotFound>, o: mini.Option<Denied>) => mini.or(r, o),
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[10, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("orElse infers as mini's does, whatever the two types are", () => {
	// Given: a receiver and a fallback of each pair of types
	const accepted = [
		(r: Option<never>, o: () => mini.Option<NotFound>) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(r: Option<"a">, o: () => mini.Option<"b">) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(r: Option<number>, o: () => mini.Option<null>) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(r: Option<Missing>, o: () => mini.Option<Timeout>) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(r: Option<number>, o: () => mini.Option<Any>) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		// an un-annotated callback with two arms
		(r: Option<number>, first: boolean) => {
			const o = () => (first ? Some(1) : None());

			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
	];

	// Given: unrelated types, which both forms reject
	const rejected = [
		// @ts-expect-error: a number isn't a string
		(r: Option<string>, o: () => mini.Option<number>) => r.orElse(o),
		// @ts-expect-error: a number isn't a string
		(r: Option<string>, o: () => mini.Option<number>) => mini.orElse(r, o),
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[6, 2],
		"each pair of calls should only be written",
	);
});

Deno.test("arms, a narrowed receiver, a step by name and generic code infer as mini's do", () => {
	// Given: un-annotated arms, a generic step, a receiver isSome narrowed, and
	// a function generic over the value
	const arms = (found: boolean) => (found ? Some(1) : None());
	const nothing = <T>(): mini.Option<T> => None();
	const generic = <T>(r: Option<T>, o: mini.Option<T>) => {
		return { main: r.or(o), mini: mini.or(r, o) };
	};

	// When: calling each through both forms
	const calls = [
		() => {
			const r = arms(true);

			return alike({
				main: r.or(Some(2)),
				mini: mini.or(r, Some(2)),
				same: true,
			});
		},
		() => {
			return alike({
				main: None().orElse(nothing),
				mini: mini.orElse(mini.None(), nothing),
				same: true,
			});
		},
		(r: Option<number | null>) => {
			return (
				r.isSome() &&
				alike({
					main: r.or(Some(null)),
					mini: mini.or(r, Some(null)),
					same: true,
				})
			);
		},
		(r: Option<"a">, o: mini.Option<"a">) => {
			return alike({ ...generic(r, o), same: true });
		},
	];

	// Then: each compiled, so the two agree
	assertEquals(calls.length, 4, "each pair of calls should only be written");
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const main = Some(1).or(Some(2));
	const fromMini = mini.or(mini.Some<number | null>(1), mini.Some(2));

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = alike({ main, mini: fromMini, same: true });
	const apart = alike({ main, mini: fromMini, same: false });

	// Then: only a false compiles, and each flag is handed back
	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
