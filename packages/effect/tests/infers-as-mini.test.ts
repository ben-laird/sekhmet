/**
 * What main `Effect`'s `and`, `andThen`, `or` and `orElse` infer is what mini's
 * functions do: the same call through both forms is accepted with the same
 * types, or rejected.
 */

import { type Effect, Failure, Success } from "@sekhmet/effect/effect";
import * as mini from "@sekhmet/effect/effect/mini";
import { assertEquals } from "@std/assert";
import type { IsExact } from "@std/testing/types";

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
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

/** A type with a field that a literal may leave out. */
interface Named {
	/** The one it must have */
	readonly id: number;
	/** The one it may leave out */
	readonly name?: string;
}

/** The types a call infers, in either form. */
type Inferred<F> =
	F extends mini.Effect<infer I, infer T, infer E> ? [I, T, E] : never;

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
			receiver: Effect<unknown, string, never>,
			other: mini.Effect<string, boolean, NotFound | Denied>,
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
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<string, boolean, never>,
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
			receiver: Effect<unknown, string, "a">,
			other: mini.Effect<string, boolean, "b">,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<string, boolean, null>,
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
			receiver: Effect<unknown, string, Timeout>,
			other: mini.Effect<string, boolean, Missing>,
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
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<string, boolean, NotFound | Denied>,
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
			receiver: Effect<unknown, string, Named>,
			other: mini.Effect<string, boolean, { readonly id: number }>,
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
			receiver: Effect<unknown, string, Map<string, number>>,
			other: mini.Effect<string, boolean, Map<Any, Any>>,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<string, boolean, Any>,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<string, boolean, unknown>,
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
			receiver: Effect<unknown, string, T>,
			other: mini.Effect<string, boolean, T>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Effect<unknown, string, never>,
			other: mini.Effect<string, boolean, T>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Effect<unknown, string, T>,
			other: mini.Effect<string, boolean, never>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Effect<unknown, string, D>,
			other: mini.Effect<string, boolean, D>,
		): unknown => {
			const main = receiver.and(other);
			const inMini = mini.and(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<string, boolean, Denied>,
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
			receiver: Effect<unknown, string, never>,
			other: mini.Effect<unknown, boolean, NotFound | Denied>,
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
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<unknown, boolean, never>,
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
			receiver: Effect<unknown, string, "a">,
			other: mini.Effect<unknown, boolean, "b">,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<unknown, boolean, null>,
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
			receiver: Effect<unknown, string, Timeout>,
			other: mini.Effect<unknown, boolean, Missing>,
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
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<unknown, boolean, NotFound | Denied>,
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
			receiver: Effect<unknown, string, Named>,
			other: mini.Effect<unknown, boolean, { readonly id: number }>,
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
			receiver: Effect<unknown, string, Map<string, number>>,
			other: mini.Effect<unknown, boolean, Map<Any, Any>>,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<unknown, boolean, Any>,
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
			receiver: Effect<unknown, string, number>,
			other: mini.Effect<unknown, boolean, unknown>,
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
			receiver: Effect<unknown, string, T>,
			other: mini.Effect<unknown, boolean, T>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Effect<unknown, string, never>,
			other: mini.Effect<unknown, boolean, T>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Effect<unknown, string, T>,
			other: mini.Effect<unknown, boolean, never>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Effect<unknown, string, D>,
			other: mini.Effect<unknown, boolean, D>,
		): unknown => {
			const main = receiver.andThen(() => other);
			const inMini = mini.andThen(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Effect<unknown, string, NotFound>,
			other: mini.Effect<unknown, boolean, Denied>,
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
			receiver: Effect<unknown, never, string>,
			other: mini.Effect<string, NotFound | Denied, boolean>,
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
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<string, never, boolean>,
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
			receiver: Effect<unknown, "a", string>,
			other: mini.Effect<string, "b", boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<string, null, boolean>,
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
			receiver: Effect<unknown, Timeout, string>,
			other: mini.Effect<string, Missing, boolean>,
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
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<string, NotFound | Denied, boolean>,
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
			receiver: Effect<unknown, Named, string>,
			other: mini.Effect<string, { readonly id: number }, boolean>,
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
			receiver: Effect<unknown, Map<string, number>, string>,
			other: mini.Effect<string, Map<Any, Any>, boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<string, Any, boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<string, unknown, boolean>,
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
			receiver: Effect<unknown, T, string>,
			other: mini.Effect<string, T, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Effect<unknown, never, string>,
			other: mini.Effect<string, T, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Effect<unknown, T, string>,
			other: mini.Effect<string, never, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Effect<unknown, D, string>,
			other: mini.Effect<string, D, boolean>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<string, Denied, boolean>,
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
			receiver: Effect<unknown, never, string>,
			other: mini.Effect<unknown, NotFound | Denied, boolean>,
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
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<unknown, never, boolean>,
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
			receiver: Effect<unknown, "a", string>,
			other: mini.Effect<unknown, "b", boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<unknown, null, boolean>,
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
			receiver: Effect<unknown, Timeout, string>,
			other: mini.Effect<unknown, Missing, boolean>,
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
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<unknown, NotFound | Denied, boolean>,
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
			receiver: Effect<unknown, Named, string>,
			other: mini.Effect<unknown, { readonly id: number }, boolean>,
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
			receiver: Effect<unknown, Map<string, number>, string>,
			other: mini.Effect<unknown, Map<Any, Any>, boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<unknown, Any, boolean>,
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
			receiver: Effect<unknown, number, string>,
			other: mini.Effect<unknown, unknown, boolean>,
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
			receiver: Effect<unknown, T, string>,
			other: mini.Effect<unknown, T, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(
			receiver: Effect<unknown, never, string>,
			other: mini.Effect<unknown, T, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(
			receiver: Effect<unknown, T, string>,
			other: mini.Effect<unknown, never, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Effect<unknown, D, string>,
			other: mini.Effect<unknown, D, boolean>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(
			receiver: Effect<unknown, NotFound, string>,
			other: mini.Effect<unknown, Denied, boolean>,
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

Deno.test("a conditional's arms, inputs and a step by name infer as mini's do", () => {
	// Given: un-annotated arms, a step that reads more, and a generic function
	const arms = (found: boolean) => {
		return found ? Success(1) : Failure(new NotFound());
	};
	const reads = Success<string, never, { a: number }>("a");
	const readsMore = Success<string, never, { a: number; b: number }>("b");
	const succeed = <X>(_: unknown): mini.Effect<unknown, number, X> =>
		Success(1);

	// When: calling each through both forms
	const alike = [
		infersAlike(
			{
				main: arms(true).andThen((n) => (n > 0 ? Success(n) : Failure(null))),
				mini: mini.andThen(arms(true), (n) => {
					return n > 0 ? Success(n) : Failure(null);
				}),
			},
			true,
		),
		infersAlike(
			{
				main: reads.andThen(() => readsMore),
				mini: mini.andThen(reads, () => readsMore),
			},
			true,
		),
		infersAlike(
			{
				main: Success(1).andThen(succeed),
				mini: mini.andThen(mini.Success(1), succeed),
			},
			true,
		),
	];

	// Then: the two agree
	assertEquals(alike, [true, true, true], "each should infer alike");
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const different = {
		main: Success(1).and(Success(2)),
		mini: mini.and(mini.Success<number, null>(1), mini.Success(2)),
	};

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = infersAlike(different, true);

	// Then: only a false compiles
	const apart = infersAlike(different, false);

	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
