/**
 * What main `Result`'s `and`, `andThen`, `or` and `orElse` infer is what mini's
 * functions do (#237): each call below is written through both forms, and
 * compiles only where the two infer the same types. A pair the forms both
 * reject is written twice, each half expected to fail. No call runs: each is a
 * function that is only written.
 */

import { assertEquals } from "@std/assert";
import type { IsExact } from "@std/testing/types";
import * as exclude from "@/src/core/mini/eliminate.ts";
import * as core from "@/src/core/mini/isolate.ts";
import * as mini from "../mini/mod.ts";
import { Err, Ok, type Result } from "./mod.ts";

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
type Inferred<R> = R extends mini.Result<infer T, infer E> ? [T, E] : never;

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

Deno.test("and and andThen infer the error as mini's do, whatever the two are", () => {
	// Given: a receiver and a next step of each pair of errors
	const accepted = [
		// an open receiver, and an open step
		(r: Result<number, never>, o: mini.Result<string, NotFound>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(r: Result<number, NotFound>, o: mini.Result<string, never>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		// what TypeScript joins: two literals, null, and a type the other fits
		(r: Result<number, "missing">, o: mini.Result<string, "denied">) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(r: Result<number, string>, o: mini.Result<string, null>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(r: Result<number, Timeout>, o: mini.Result<string, Missing>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(r: Result<number, NotFound>, o: mini.Result<string, Any>) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		// andThen, handed the receiver's value
		(
			r: Result<number, never>,
			o: (n: number) => mini.Result<string, Denied>,
		) => {
			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		(
			r: Result<number, "missing">,
			o: (n: number) => mini.Result<1, "denied">,
		) => {
			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		(r: Result<number, Missing>, o: (n: number) => mini.Result<1, Timeout>) => {
			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
	];

	// Given: unrelated errors, which both forms reject
	const rejected = [
		(r: Result<number, NotFound>, o: mini.Result<1, Denied>) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return r.and(o);
		},
		(r: Result<number, NotFound>, o: mini.Result<1, Denied>) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return mini.and(r, o);
		},
		(r: Result<number, NotFound>, o: () => mini.Result<1, Denied>) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return r.andThen(o);
		},
		(r: Result<number, NotFound>, o: () => mini.Result<1, Denied>) => {
			// @ts-expect-error: a Denied isn't a NotFound
			return mini.andThen(r, o);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[9, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("or and orElse infer the value as mini's do, whatever the two are", () => {
	// Given: a receiver and a fallback of each pair of values
	const accepted = [
		(r: Result<never, NotFound>, o: mini.Result<number, Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Result<number, NotFound>, o: mini.Result<never, Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Result<"on", NotFound>, o: mini.Result<"off", Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Result<number, NotFound>, o: mini.Result<null, Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		(r: Result<Missing, NotFound>, o: mini.Result<Timeout, Denied>) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		// orElse, handed the receiver's error
		(
			r: Result<never, NotFound>,
			o: (e: NotFound) => mini.Result<1, Denied>,
		) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(
			r: Result<number, NotFound>,
			o: (e: NotFound) => mini.Result<null, Denied>,
		) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
		(
			r: Result<number, NotFound>,
			o: (e: NotFound) => mini.Result<Any, never>,
		) => {
			return alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true });
		},
	];

	// Given: unrelated values, which both forms reject
	const rejected = [
		// @ts-expect-error: a string isn't a number
		(r: Result<number, NotFound>, o: mini.Result<string, Denied>) => r.or(o),
		(r: Result<number, NotFound>, o: mini.Result<string, Denied>) => {
			// @ts-expect-error: a string isn't a number
			return mini.or(r, o);
		},
		(r: Result<number, NotFound>, o: () => mini.Result<string, never>) => {
			// @ts-expect-error: a string isn't a number
			return r.orElse(o);
		},
		(r: Result<number, NotFound>, o: () => mini.Result<string, never>) => {
			// @ts-expect-error: a string isn't a number
			return mini.orElse(r, o);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[8, 4],
		"each pair of calls should only be written",
	);
});

Deno.test("narrowed receivers infer as mini's do, from the variant they hold", () => {
	// Given: receivers narrowed by a method, by mini's predicate and by enum
	// core, each read as holding its variant's type in both places
	const accepted = [
		(
			r: Result<number, NotFound>,
			o: (n: number) => mini.Result<string, never>,
		) => {
			return (
				r.isOk() &&
				alike({ main: r.andThen(o), mini: mini.andThen(r, o), same: true })
			);
		},
		(
			r: Result<number, NotFound>,
			o: (n: number) => mini.Result<string, never>,
		) => {
			return (
				mini.isOk(r) &&
				alike({ main: r.andThen(o), mini: mini.andThen(r, o), same: true })
			);
		},
		(r: Result<number, NotFound>, o: mini.Result<number, Denied>) => {
			return (
				core.isolate(r, "Ok") &&
				alike({ main: r.or(o), mini: mini.or(r, o), same: true })
			);
		},
		(r: Result<number, NotFound>, o: mini.Result<NotFound, Denied>) => {
			return (
				r.isErr() && alike({ main: r.or(o), mini: mini.or(r, o), same: true })
			);
		},
		// the …And guards, each form's own on a main receiver
		(r: Result<1 | 2, NotFound>, o: (n: 1) => mini.Result<[1], never>) => {
			return (
				r.isOkAnd((n): n is 1 => n === 1) &&
				alike({ main: r.andThen(o), mini: mini.andThen(r, o), same: true })
			);
		},
		(
			r: Result<number, NotFound | Denied>,
			o: (e: NotFound) => mini.Result<never, NotFound>,
		) => {
			return (
				r.isErrAnd((e): e is NotFound => "id" in e) &&
				alike({ main: r.orElse(o), mini: mini.orElse(r, o), same: true })
			);
		},
	];

	// Given: a next step of another error, or a fallback of another value,
	// which both falsely reject (accepted, D110 in docs/decisions/)
	const rejected = [
		(r: Result<number, NotFound>, o: mini.Result<string, Denied>) => {
			// @ts-expect-error: the narrowed Ok's number is taken for the error
			return r.isOk() && r.and(o);
		},
		(r: Result<number, NotFound>, o: mini.Result<string, Denied>) => {
			// @ts-expect-error: the narrowed Ok's number is taken for the error
			return r.isOk() && mini.and(r, o);
		},
		(
			r: Result<number, NotFound>,
			o: (e: NotFound) => mini.Result<string, never>,
		) => {
			// @ts-expect-error: the narrowed Err's NotFound is taken for the value
			return r.isErr() && r.orElse(o);
		},
		(
			r: Result<number, NotFound>,
			o: (e: NotFound) => mini.Result<string, never>,
		) => {
			// @ts-expect-error: the narrowed Err's NotFound is taken for the value
			return r.isErr() && mini.orElse(r, o);
		},
		// even the receiver's own error, or a default of its own value
		(r: Result<number, NotFound>, o: mini.Result<string, NotFound>) => {
			// @ts-expect-error: the narrowed Ok's number is taken for the error
			return r.isOk() && r.and(o);
		},
		(r: Result<number, NotFound>, o: mini.Result<string, NotFound>) => {
			// @ts-expect-error: the narrowed Ok's number is taken for the error
			return r.isOk() && mini.and(r, o);
		},
		(r: Result<number, NotFound>, o: mini.Result<number, never>) => {
			// @ts-expect-error: the narrowed Err's NotFound is taken for the value
			return r.isErr() && r.or(o);
		},
		(r: Result<number, NotFound>, o: mini.Result<number, never>) => {
			// @ts-expect-error: the narrowed Err's NotFound is taken for the value
			return r.isErr() && mini.or(r, o);
		},
		// generic code, even with the error the next step shares
		<T, E, U>(r: Result<T, E>, o: mini.Result<U, E>) => {
			// @ts-expect-error: the narrowed Ok's T is taken for E
			return r.isOk() && r.and(o);
		},
		<T, E, U>(r: Result<T, E>, o: mini.Result<U, E>) => {
			// @ts-expect-error: the narrowed Ok's T is taken for E
			return r.isOk() && mini.and(r, o);
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[6, 10],
		"each pair of calls should only be written",
	);
});

Deno.test("unions of receivers infer as mini's do", () => {
	// Given: unions that disagree on what the call doesn't use
	const accepted = [
		(
			r: Result<number, NotFound> | Result<Date, NotFound>,
			o: mini.Result<1, never>,
		) => {
			return alike({ main: r.and(o), mini: mini.and(r, o), same: true });
		},
		(
			r: Result<number, NotFound> | Result<number, Denied>,
			o: mini.Result<1, never>,
		) => {
			return alike({ main: r.or(o), mini: mini.or(r, o), same: true });
		},
		// one that disagrees on what it uses, once annotated with one type
		(u: Result<number, NotFound> | Result<string, NotFound>) => {
			const r: Result<number | string, NotFound> = u;
			const o = (value: number | string) => Ok(value);

			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
	];

	// Given: a union that disagrees on what the call uses, which both reject
	const rejected = [
		(r: Result<number, NotFound> | Result<string, NotFound>) => {
			// @ts-expect-error: the callback would be handed a number or a string
			return r.andThen((value) => Ok(value));
		},
		(r: Result<number, NotFound> | Result<string, NotFound>) => {
			// @ts-expect-error: the callback would be handed a number or a string
			return mini.andThen(r, (value) => Ok(value));
		},
	];

	// When: they are only written

	// Then: each compiled as stated
	assertEquals(
		[accepted.length, rejected.length],
		[3, 2],
		"each pair of calls should only be written",
	);
});

Deno.test("arms, a step by name and generic code infer as mini's do", () => {
	// Given: un-annotated arms, a generic step, and a function generic over
	// both types
	const arms = (found: boolean) => {
		return found ? Ok(1) : Err<number, NotFound>({ id: "a" });
	};
	const parse = <X>(_: unknown): mini.Result<number, X> => Ok(1);
	const generic = <T, E>(r: Result<T, E>, o: (e: E) => mini.Result<T, E>) => {
		return { main: r.orElse(o).and(r), mini: mini.and(mini.orElse(r, o), r) };
	};

	// When: calling each through both forms
	const calls = [
		() => {
			const r = arms(true);
			const o = (n: number) => (n > 0 ? Ok(n) : Err(null));

			return alike({
				main: r.andThen(o),
				mini: mini.andThen(r, o),
				same: true,
			});
		},
		() => {
			const r = arms(false);

			return alike({
				main: r.orElse(() => Ok(null)),
				mini: mini.orElse(r, () => Ok(null)),
				same: true,
			});
		},
		() => {
			return alike({
				main: Ok(1).andThen(parse),
				mini: mini.andThen(mini.Ok(1), parse),
				same: true,
			});
		},
		(
			r: Result<number, NotFound>,
			o: (e: NotFound) => mini.Result<number, NotFound>,
		) => {
			return alike({ ...generic(r, o), same: true });
		},
	];

	// Then: each compiled, so the two agree
	assertEquals(calls.length, 4, "each pair of calls should only be written");
});

Deno.test("a mini receiver that enum core narrowed infers as a main one does", () => {
	// Given: the same narrowing of a mini and of a main receiver, which both
	// read from the variant they hold
	const calls = [
		(r: mini.Result<unknown, unknown>, m: Result<unknown, unknown>) => {
			return (
				exclude.eliminate(r, "Err") &&
				exclude.eliminate(m, "Err") &&
				alike({
					main: m.or(Ok("s")),
					mini: mini.or(r, mini.Ok("s")),
					same: true,
				})
			);
		},
		(r: mini.Result<number, string>, m: Result<number, string>) => {
			return (
				core.isolate(r, "Ok") &&
				core.isolate(m, "Ok") &&
				alike({
					main: m.andThen(() => Err(1)),
					mini: mini.andThen(r, () => mini.Err(1)),
					same: true,
				})
			);
		},
	];

	// When: they are only written

	// Then: each compiled, so the two agree
	assertEquals(calls.length, 2, "each pair of calls should only be written");
});

Deno.test("a known gap: mini's …And guards narrow a main receiver apart from a mini one", () => {
	// Given: mini's isOkAnd and isErrAnd on a mini and on a main receiver. On
	// the main one the variant's kind leaks into the other type
	const calls = [
		(r: mini.Result<number, string>, m: Result<number, string>) => {
			const is1 = (n: number): n is 1 => n === 1;

			return (
				mini.isOkAnd(r, is1) &&
				mini.isOkAnd(m, is1) &&
				alike({
					main: mini.andThen(m, (n) => mini.Ok(n)),
					mini: mini.andThen(r, (n) => mini.Ok(n)),
					// @ts-expect-error: the main receiver's error is 1 | "Ok", not 1
					same: true,
				})
			);
		},
		(r: mini.Result<number, string>, m: Result<number, string>) => {
			const isX = (e: string): e is "x" => e === "x";

			return (
				mini.isErrAnd(r, isX) &&
				mini.isErrAnd(m, isX) &&
				alike({
					main: mini.orElse(m, (e) => mini.Err(e)),
					mini: mini.orElse(r, (e) => mini.Err(e)),
					// @ts-expect-error: the main receiver's value is "Err" | "x", not "x"
					same: true,
				})
			);
		},
	];

	// When: they are only written

	// Then: each compiled as stated, until #237's follow-up closes the gap
	assertEquals(calls.length, 2, "each pair of calls should only be written");
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const main = Ok(1).and(Ok(2));
	const fromMini = mini.and(mini.Ok<number, null>(1), mini.Ok(2));

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = alike({ main, mini: fromMini, same: true });
	const apart = alike({ main, mini: fromMini, same: false });

	// Then: only a false compiles, and each flag is handed back
	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
