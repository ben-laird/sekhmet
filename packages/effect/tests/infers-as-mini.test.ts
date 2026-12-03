/**
 * What main `Effect`'s `and`, `andThen`, `or`, `orElse`, `mapInput` and
 * `provide` infer is what mini's
 * functions do (#237): each call below is written through both forms, and
 * compiles only where the two infer the same input, value and error. A pair
 * the forms both reject is written twice, each half expected to fail. No call
 * runs: each is a function that is only written. Exercises `@sekhmet/effect`'s
 * effect module.
 */

import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import * as mini from "@sekhmet/effect/effect/mini";
import { assertEquals } from "@std/assert";
import type { IsExact } from "@std/testing/types";

/** What the app's effects read. */
interface Config {
	/** Where the database is */
	readonly url: string;
}

/** A config that says more. */
interface PooledConfig extends Config {
	/** How many connections to hold */
	readonly pool: number;
}

/** Whether a feature is on. */
type Mode = "on" | "off";

/** A config that says whether a feature is on. */
interface ModeConfig extends Config {
	/** The feature's mode */
	readonly mode: Mode;
}

/** An open database, which has nothing in common with a config. */
interface Database {
	/** The connection's name */
	readonly connection: number;
}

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

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

/** The types a call infers, in either form. */
type Inferred<F> =
	F extends mini.Effect<infer I, infer T, infer E> ? [I, T, E] : never;

/**
 * One call through both forms. `same` is a `true` that compiles only where the
 * two infer the same types.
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

Deno.test("and and andThen infer the error and input as mini's do", () => {
	// Given: a receiver and a next step of each pair of types
	const accepted = [
		// and: the value is the next step's input; an open error, and literals
		(r: Effect<Config, number, never>, o: mini.Effect<number, 1, NotFound>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(
			r: Effect<Config, number, "missing">,
			o: mini.Effect<number, 1, "denied">,
		) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(
			r: Effect<Config, number, Timeout>,
			o: mini.Effect<number, 1, Missing>,
		) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(r: Effect<Config, 1, NotFound>, o: mini.Effect<number, 1, Any>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		// andThen: the input is what both steps need
		(
			r: Effect<Config, number, never>,
			o: (n: number) => mini.Effect<PooledConfig, 1, NotFound>,
		) => {
			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		(
			r: Effect<unknown, number, "missing">,
			o: (n: number) => mini.Effect<Config, 1, "denied">,
		) => {
			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
	];

	// Given: unrelated errors, and unrelated inputs, which both forms reject
	const rejected = [
		(
			r: Effect<Config, number, NotFound>,
			o: mini.Effect<number, 1, Denied>,
		) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return r.and(o);
		},
		(
			r: Effect<Config, number, NotFound>,
			o: mini.Effect<number, 1, Denied>,
		) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return mini.and(r, o);
		},
		(
			r: Effect<Config, number, never>,
			o: () => mini.Effect<Database, 1, never>,
		) => {
			// @ts-expect-error: a config isn't a database
			return r.andThen(o);
		},
		(
			r: Effect<Config, number, never>,
			o: () => mini.Effect<Database, 1, never>,
		) => {
			// @ts-expect-error: a config isn't a database
			return mini.andThen(r, o);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[6, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("or and orElse infer the value and input as mini's do", () => {
	// Given: a receiver and a fallback of each pair of types
	const accepted = [
		// or: the error is the fallback's input; an open value, and null
		(
			r: Effect<Config, never, NotFound>,
			o: mini.Effect<NotFound, 1, Denied>,
		) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(
			r: Effect<Config, number, NotFound>,
			o: mini.Effect<NotFound, null, never>,
		) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(
			r: Effect<Config, "on", NotFound>,
			o: mini.Effect<NotFound, "off", never>,
		) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		// orElse: the input is what both steps need
		(
			r: Effect<Config, number, NotFound>,
			o: (e: NotFound) => mini.Effect<PooledConfig, null, Denied>,
		) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(
			r: Effect<Config, Missing, NotFound>,
			o: (e: NotFound) => mini.Effect<Config, Timeout, never>,
		) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
	];

	// Given: unrelated values, which both forms reject
	const rejected = [
		(
			r: Effect<Config, number, NotFound>,
			o: mini.Effect<NotFound, string, never>,
		) => {
			// @ts-expect-error: a string isn't a number
			return r.or(o);
		},
		(
			r: Effect<Config, number, NotFound>,
			o: mini.Effect<NotFound, string, never>,
		) => {
			// @ts-expect-error: a string isn't a number
			return mini.or(r, o);
		},
		(
			r: Effect<Config, number, NotFound>,
			o: () => mini.Effect<Config, string, never>,
		) => {
			// @ts-expect-error: a string isn't a number
			return r.orElse(o);
		},
		(
			r: Effect<Config, number, NotFound>,
			o: () => mini.Effect<Config, string, never>,
		) => {
			// @ts-expect-error: a string isn't a number
			return mini.orElse(r, o);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[5, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("arms, unions of receivers, a step by name and generic code infer as mini's do", () => {
	// Given: un-annotated arms, a generic step, a union that disagrees on its
	// value, and a function generic over all three types
	const arms = (found: boolean) => {
		return found ? Success(1) : Failure<number, NotFound>({ id: "a" });
	};
	const succeed = <X>(_: unknown): mini.Effect<unknown, number, X> => {
		return Success(1);
	};
	const generic = <I, T, E>(
		r: Effect<I, T, E>,
		o: (t: T) => mini.Effect<I, T, E>,
	) => {
		return {
			main: r.andThen(o).andThen(o),
			mini: mini.andThen(mini.andThen(r, o), o),
		};
	};

	// When: calling each through both forms
	const accepted = [
		() => {
			const r = arms(true);
			const o = (n: number) => (n > 0 ? Success(n) : Failure(null));

			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		() => {
			return alike({
				main: Success(1).andThen(succeed),
				mini: mini.andThen(mini.Success(1), succeed),
				same: true,
			});
		},
		(
			u: Effect<Config, number, NotFound> | Effect<Config, string, NotFound>,
		) => {
			const r: Effect<Config, number | string, NotFound> = u;
			const o = (value: number | string) => Success(value);

			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		(
			r: Effect<Config, number, NotFound>,
			o: (t: number) => mini.Effect<Config, number, NotFound>,
		) => {
			return alike({ ...generic(r, o), same: true });
		},
	];
	const rejected = [
		(
			u: Effect<Config, number, NotFound> | Effect<Config, string, NotFound>,
		) => {
			// @ts-expect-error: the callback would be handed a number or a string
			return u.andThen((value) => Success(value));
		},
		(
			u: Effect<Config, number, NotFound> | Effect<Config, string, NotFound>,
		) => {
			// @ts-expect-error: the callback would be handed a number or a string
			return mini.andThen(u, (value) => Success(value));
		},
	];

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[4, 2],
		"each pair of calls should only be written",
	);
});

Deno.test("mapInput and provide infer the input as mini's do", () => {
	// Given: a receiver, and an adapt or an input of each kind
	const accepted = [
		// mapInput: the new input is adapt's; its return is the receiver's input
		(r: Effect<Config, number, NotFound>, adapt: (url: string) => Config) => {
			return alike({
				main: r.mapInput(adapt),
				mini: mini.mapInput(r, adapt),
				same: true,
			});
		},
		(r: Effect<Config, number, never>, adapt: (_: unknown) => PooledConfig) => {
			return alike({
				main: r.mapInput(adapt),
				mini: mini.mapInput(r, adapt),
				same: true,
			});
		},
		(r: Effect<unknown, number, never>, adapt: (n: number) => number) => {
			return alike({
				main: r.mapInput(adapt),
				mini: mini.mapInput(r, adapt),
				same: true,
			});
		},
		// provide: the input given, whether it says more or is a literal
		(r: Effect<Config, number, NotFound>, input: PooledConfig) => {
			return alike({
				main: r.provide(input),
				mini: mini.provide(r, input),
				same: true,
			});
		},
		(r: Effect<Mode, number, never>) => {
			return alike({
				main: r.provide("on"),
				mini: mini.provide(r, "on"),
				same: true,
			});
		},
	];

	// Given: a literal that widens to a string, and an input the receiver can't
	// read, which both forms reject
	const rejected = [
		(r: Effect<ModeConfig, number, never>) => {
			// @ts-expect-error: the unannotated "on" widens to a string
			return r.mapInput((url: string) => ({ url, mode: "on" }));
		},
		(r: Effect<ModeConfig, number, never>) => {
			// @ts-expect-error: the unannotated "on" widens to a string
			return mini.mapInput(r, (url: string) => ({ url, mode: "on" }));
		},
		(r: Effect<Config, number, never>, input: Database) => {
			// @ts-expect-error: a database isn't a config
			return r.provide(input);
		},
		(r: Effect<Config, number, never>, input: Database) => {
			// @ts-expect-error: a database isn't a config
			return mini.provide(r, input);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[5, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const main = Success(1).and(Success(2));
	const fromMini = mini.and(mini.Success<number, null>(1), mini.Success(2));

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = alike({ main, mini: fromMini, same: true });
	const apart = alike({ main, mini: fromMini, same: false });

	// Then: only a false compiles, and each flag is handed back
	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
