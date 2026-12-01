/**
 * What main `Result`'s `and`, `andThen`, `or` and `orElse` infer is what mini's
 * functions do: the same call through both forms is accepted with the same
 * types, or rejected.
 */

import { assertEquals } from "@std/assert";
import type { IsExact } from "@std/testing/types";
import * as core from "@/src/core/mini/isolate.ts";
import * as mini from "../mini/mod.ts";
import { Err, Ok, type Result } from "./mod.ts";

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A lookup's error: the caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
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

/** A type with a field that a literal may leave out. */
interface Named {
	/** The one it must have */
	readonly id: number;
	/** The one it may leave out */
	readonly name?: string;
}

/** The types a call infers, in either form. */
type Inferred<R> = R extends mini.Result<infer T, infer E> ? [T, E] : never;

/**
 * Whether a call infers the same types through main and through mini: `same`
 * is a `true` that compiles only where it does.
 */
function infersAlike<M, N>(
	_calls: { readonly main: M; readonly mini: N },
	same: IsExact<Inferred<M>, Inferred<N>>,
): boolean {
	return same;
}

Deno.test("and infers as mini's does, whatever the two types are", () => {
	// Given: values of each pair of types, which are only typed
	const calls = [
		// an open receiver
		(
			receiver: Result<string, never>,
			other: mini.Result<boolean, NotFound | Denied>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// an open argument
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, never>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// two literals
		(
			receiver: Result<string, "a">,
			other: mini.Result<boolean, "b">,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// null
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, null>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// a class the other fits
		(
			receiver: Result<string, Timeout>,
			other: mini.Result<boolean, Missing>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// a wider declared union
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, NotFound | Denied>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// an optional field
		(
			receiver: Result<string, Named>,
			other: mini.Result<boolean, { readonly id: number }>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// a Map
		(
			receiver: Result<string, Map<string, number>>,
			other: mini.Result<boolean, Map<Any, Any>>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// any
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, Any>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// unknown
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, unknown>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.and(other),
					mini: mini.and(receiver, other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(
			receiver: Result<string, T>,
			other: mini.Result<boolean, T>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Result<string, never>,
			other: mini.Result<boolean, T>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Result<string, T>,
			other: mini.Result<boolean, never>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Result<string, D>,
			other: mini.Result<boolean, D>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, Denied>,
		): unknown => {
			return [
				// @ts-expect-error: they share no type
				receiver.and(other),
				// @ts-expect-error: nor do they in mini
				mini.and(receiver, other),
			];
		},
	];

	// When: each is only written
	const written = calls.map((call) => typeof call);

	// Then: each compiles only while the two forms agree
	assertEquals(
		written.every((kind) => kind === "function"),
		true,
		"each pair of calls should only be written",
	);
});

Deno.test("andThen infers as mini's does, whatever the two types are", () => {
	// Given: values of each pair of types, which are only typed
	const calls = [
		// an open receiver
		(
			receiver: Result<string, never>,
			other: mini.Result<boolean, NotFound | Denied>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// an open argument
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, never>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// two literals
		(
			receiver: Result<string, "a">,
			other: mini.Result<boolean, "b">,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// null
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, null>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// a class the other fits
		(
			receiver: Result<string, Timeout>,
			other: mini.Result<boolean, Missing>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// a wider declared union
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, NotFound | Denied>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// an optional field
		(
			receiver: Result<string, Named>,
			other: mini.Result<boolean, { readonly id: number }>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// a Map
		(
			receiver: Result<string, Map<string, number>>,
			other: mini.Result<boolean, Map<Any, Any>>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// any
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, Any>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// unknown
		(
			receiver: Result<string, number>,
			other: mini.Result<boolean, unknown>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.andThen(() => other),
					mini: mini.andThen(receiver, () => other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(
			receiver: Result<string, T>,
			other: mini.Result<boolean, T>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Result<string, never>,
			other: mini.Result<boolean, T>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Result<string, T>,
			other: mini.Result<boolean, never>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Result<string, D>,
			other: mini.Result<boolean, D>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Result<string, NotFound>,
			other: mini.Result<boolean, Denied>,
		): unknown => {
			return [
				// @ts-expect-error: they share no type
				receiver.andThen(() => other),
				// @ts-expect-error: nor do they in mini
				mini.andThen(receiver, () => other),
			];
		},
	];

	// When: each is only written
	const written = calls.map((call) => typeof call);

	// Then: each compiles only while the two forms agree
	assertEquals(
		written.every((kind) => kind === "function"),
		true,
		"each pair of calls should only be written",
	);
});

Deno.test("or infers as mini's does, whatever the two types are", () => {
	// Given: values of each pair of types, which are only typed
	const calls = [
		// an open receiver
		(
			receiver: Result<never, string>,
			other: mini.Result<NotFound | Denied, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// an open argument
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<never, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// two literals
		(
			receiver: Result<"a", string>,
			other: mini.Result<"b", boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// null
		(
			receiver: Result<number, string>,
			other: mini.Result<null, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// a class the other fits
		(
			receiver: Result<Timeout, string>,
			other: mini.Result<Missing, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// a wider declared union
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<NotFound | Denied, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// an optional field
		(
			receiver: Result<Named, string>,
			other: mini.Result<{ readonly id: number }, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// a Map
		(
			receiver: Result<Map<string, number>, string>,
			other: mini.Result<Map<Any, Any>, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// any
		(
			receiver: Result<number, string>,
			other: mini.Result<Any, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// unknown
		(
			receiver: Result<number, string>,
			other: mini.Result<unknown, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(
			receiver: Result<T, string>,
			other: mini.Result<T, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Result<never, string>,
			other: mini.Result<T, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Result<T, string>,
			other: mini.Result<never, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Result<D, string>,
			other: mini.Result<D, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<Denied, boolean>,
		): unknown => {
			return [
				// @ts-expect-error: they share no type
				receiver.or(other),
				// @ts-expect-error: nor do they in mini
				mini.or(receiver, other),
			];
		},
	];

	// When: each is only written
	const written = calls.map((call) => typeof call);

	// Then: each compiles only while the two forms agree
	assertEquals(
		written.every((kind) => kind === "function"),
		true,
		"each pair of calls should only be written",
	);
});

Deno.test("orElse infers as mini's does, whatever the two types are", () => {
	// Given: values of each pair of types, which are only typed
	const calls = [
		// an open receiver
		(
			receiver: Result<never, string>,
			other: mini.Result<NotFound | Denied, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// an open argument
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<never, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// two literals
		(
			receiver: Result<"a", string>,
			other: mini.Result<"b", boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// null
		(
			receiver: Result<number, string>,
			other: mini.Result<null, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// a class the other fits
		(
			receiver: Result<Timeout, string>,
			other: mini.Result<Missing, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// a wider declared union
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<NotFound | Denied, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// an optional field
		(
			receiver: Result<Named, string>,
			other: mini.Result<{ readonly id: number }, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// a Map
		(
			receiver: Result<Map<string, number>, string>,
			other: mini.Result<Map<Any, Any>, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// any
		(
			receiver: Result<number, string>,
			other: mini.Result<Any, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// unknown
		(
			receiver: Result<number, string>,
			other: mini.Result<unknown, boolean>,
		): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(
			receiver: Result<T, string>,
			other: mini.Result<T, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Result<never, string>,
			other: mini.Result<T, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Result<T, string>,
			other: mini.Result<never, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Result<D, string>,
			other: mini.Result<D, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Result<NotFound, string>,
			other: mini.Result<Denied, boolean>,
		): unknown => {
			return [
				// @ts-expect-error: they share no type
				receiver.orElse(() => other),
				// @ts-expect-error: nor do they in mini
				mini.orElse(receiver, () => other),
			];
		},
	];

	// When: each is only written
	const written = calls.map((call) => typeof call);

	// Then: each compiles only while the two forms agree
	assertEquals(
		written.every((kind) => kind === "function"),
		true,
		"each pair of calls should only be written",
	);
});

Deno.test("a conditional's arms, a step by name and what a callback holds infer as mini's do", () => {
	// Given: un-annotated arms, and a generic function
	const arms = (found: boolean) => (found ? Ok(1) : Err(new NotFound()));
	const parse = <X>(_: unknown): mini.Result<number, X> => Ok(1);

	// When: calling each through both forms
	const alike = [
		infersAlike(
			{
				main: arms(true).andThen((n) => (n > 0 ? Ok(n) : Err(null))),
				mini: mini.andThen(arms(true), (n) => (n > 0 ? Ok(n) : Err(null))),
			},
			true,
		),
		infersAlike(
			{
				main: arms(false).orElse(() => Ok(null)),
				mini: mini.orElse(arms(false), () => Ok(null)),
			},
			true,
		),
		infersAlike(
			{ main: Ok(1).andThen(parse), mini: mini.andThen(mini.Ok(1), parse) },
			true,
		),
		infersAlike(
			{
				main: arms(true).andThen(parse),
				mini: mini.andThen(arms(true), parse),
			},
			true,
		),
	];

	// Then: the two agree
	assertEquals(alike, [true, true, true, true], "each should infer alike");
});

Deno.test("a narrowed receiver, and a union of them, infer as mini's do", () => {
	// Given: a receiver narrowed to an Ok, one narrowed to an Err, and one of
	// two unrelated values
	const found: Result<number, NotFound> = Ok(1);
	const failed: Result<number, NotFound> = Err(new NotFound());
	const either = (
		first: boolean,
	): Result<number, NotFound> | Result<Date, NotFound> => {
		return first ? Ok(1) : Ok(new Date(0));
	};
	if (!found.isOk() || !failed.isErr()) throw new Error("one is of each");

	// When: following, recovering and giving them a fallback through both forms
	const alike = [
		infersAlike(
			{
				main: found.and(Err(new Denied())),
				mini: mini.and(found, mini.Err(new Denied())),
			},
			true,
		),
		infersAlike(
			{
				main: found.andThen((n) => (n > 0 ? Ok(n) : Err(new Denied()))),
				mini: mini.andThen(found, (n) => {
					return n > 0 ? mini.Ok(n) : mini.Err(new Denied());
				}),
			},
			true,
		),
		infersAlike(
			{
				main: failed.or(Ok("a")),
				mini: mini.or(failed, mini.Ok("a")),
			},
			true,
		),
		infersAlike(
			{
				main: failed.orElse((error) => Ok(error.id)),
				mini: mini.orElse(failed, (error) => mini.Ok(error.id)),
			},
			true,
		),
		infersAlike(
			{
				main: either(true).and(Ok("a")),
				mini: mini.and(either(true), mini.Ok("a")),
			},
			true,
		),
	];

	// Then: the two agree, and read the error an Ok can't hold as open
	const open: Result<never, Denied> = found.and(Err(new Denied()));

	assertEquals(
		[alike, open.isErr()],
		[[true, true, true, true, true], true],
		"each should infer alike",
	);
});

Deno.test("a main receiver that mini's predicates or enum core narrowed infers alike", () => {
	// Given: main Results, each narrowed by a function that isn't a method
	const isolated: Result<number, NotFound> = Ok(1);
	const found: Result<number, NotFound> = Ok(1);
	const failed: Result<number, NotFound> = Err(new NotFound());
	if (
		!core.isolate(isolated, "Ok") ||
		!mini.isOk(found) ||
		!mini.isErr(failed)
	) {
		throw new Error("two are an Ok, and one an Err");
	}

	// When: following and recovering them through both forms
	const alike = [
		infersAlike(
			{
				main: isolated.and(Err(new NotFound())),
				mini: mini.and(isolated, mini.Err(new NotFound())),
			},
			true,
		),
		infersAlike(
			{
				main: found.and(Err(new NotFound())),
				mini: mini.and(found, mini.Err(new NotFound())),
			},
			true,
		),
		infersAlike(
			{
				main: failed.or(Ok("a")),
				mini: mini.or(failed, mini.Ok("a")),
			},
			true,
		),
		infersAlike(
			{
				main: failed.orElse((error) => Ok(error.id)),
				mini: mini.orElse(failed, (error) => mini.Ok(error.id)),
			},
			true,
		),
	];

	// Then: the two agree
	assertEquals(alike, [true, true, true, true], "each should infer alike");
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const different = {
		main: Ok(1).and(Ok(2)),
		mini: mini.and(mini.Ok<number, null>(1), mini.Ok(2)),
	};

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = infersAlike(different, true);

	// Then: only a false compiles
	const apart = infersAlike(different, false);

	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
