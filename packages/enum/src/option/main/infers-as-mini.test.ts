/**
 * What main `Option`'s `or` and `orElse` infer is what mini's functions do: the
 * same call through both forms is accepted with the same types, or rejected.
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

/** `any`, as untyped code hands it over. */
type Any = ReturnType<typeof JSON.parse>;

/** A type with a field that a literal may leave out. */
interface Named {
	/** The one it must have */
	readonly id: number;
	/** The one it may leave out */
	readonly name?: string;
}

/** The type a call infers, in either form. */
type Inferred<O> = O extends mini.Option<infer T> ? [T] : never;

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

Deno.test("or infers as mini's does, whatever the two types are", () => {
	// Given: values of each pair of types, which are only typed
	const calls = [
		// an open receiver
		(
			receiver: Option<never>,
			other: mini.Option<NotFound | Denied>,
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
		(receiver: Option<NotFound>, other: mini.Option<never>): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// two literals
		(receiver: Option<"a">, other: mini.Option<"b">): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// null
		(receiver: Option<number>, other: mini.Option<null>): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// a class the other fits
		(receiver: Option<Timeout>, other: mini.Option<Missing>): boolean => {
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
			receiver: Option<NotFound>,
			other: mini.Option<NotFound | Denied>,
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
			receiver: Option<Named>,
			other: mini.Option<{ readonly id: number }>,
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
			receiver: Option<Map<string, number>>,
			other: mini.Option<Map<Any, Any>>,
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
		(receiver: Option<number>, other: mini.Option<Any>): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// unknown
		(receiver: Option<number>, other: mini.Option<unknown>): boolean => {
			return infersAlike(
				{
					main: receiver.or(other),
					mini: mini.or(receiver, other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(receiver: Option<T>, other: mini.Option<T>): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(receiver: Option<never>, other: mini.Option<T>): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(receiver: Option<T>, other: mini.Option<never>): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Option<D>,
			other: mini.Option<D>,
		): unknown => {
			const main = receiver.or(other);
			const inMini = mini.or(receiver, other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(receiver: Option<NotFound>, other: mini.Option<Denied>): unknown => {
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
			receiver: Option<never>,
			other: mini.Option<NotFound | Denied>,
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
		(receiver: Option<NotFound>, other: mini.Option<never>): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// two literals
		(receiver: Option<"a">, other: mini.Option<"b">): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// null
		(receiver: Option<number>, other: mini.Option<null>): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// a class the other fits
		(receiver: Option<Timeout>, other: mini.Option<Missing>): boolean => {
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
			receiver: Option<NotFound>,
			other: mini.Option<NotFound | Denied>,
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
			receiver: Option<Named>,
			other: mini.Option<{ readonly id: number }>,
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
			receiver: Option<Map<string, number>>,
			other: mini.Option<Map<Any, Any>>,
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
		(receiver: Option<number>, other: mini.Option<Any>): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// unknown
		(receiver: Option<number>, other: mini.Option<unknown>): boolean => {
			return infersAlike(
				{
					main: receiver.orElse(() => other),
					mini: mini.orElse(receiver, () => other),
				},
				true,
			);
		},
		// generic: the parameter twice
		<T>(receiver: Option<T>, other: mini.Option<T>): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open receiver
		<T>(receiver: Option<never>, other: mini.Option<T>): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: an open argument
		<T>(receiver: Option<T>, other: mini.Option<never>): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// generic: a constrained one
		<D extends Missing>(
			receiver: Option<D>,
			other: mini.Option<D>,
		): unknown => {
			const main = receiver.orElse(() => other);
			const inMini = mini.orElse(receiver, () => other);
			const there: typeof inMini = main;

			return there;
		},
		// rejected by both: two unrelated classes
		(receiver: Option<NotFound>, other: mini.Option<Denied>): unknown => {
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

Deno.test("a conditional's arms, a narrowed receiver and a step by name infer as mini's do", () => {
	// Given: un-annotated arms, and a generic function
	const arms = (found: boolean) => (found ? Some(1) : None());
	const nothing = <T>(): mini.Option<T> => None();
	const count = Some<number | null>(1);

	// When: calling each through both forms
	const alike = [
		infersAlike(
			{ main: arms(true).or(Some(2)), mini: mini.or(arms(true), Some(2)) },
			true,
		),
		infersAlike(
			{
				main: arms(false).orElse(() => arms(true)),
				mini: mini.orElse(arms(false), () => arms(true)),
			},
			true,
		),
		infersAlike(
			{
				main: None().orElse(nothing),
				mini: mini.orElse(mini.None(), nothing),
			},
			true,
		),
		count.isSome() &&
			infersAlike(
				{ main: count.or(Some(null)), mini: mini.or(count, Some(null)) },
				true,
			),
	];

	// Then: the two agree
	assertEquals(alike, [true, true, true, true], "each should infer alike");
});

Deno.test("a control: the comparison tells two inferences apart", () => {
	// Given: calls that infer different types
	const different = {
		main: Some(1).or(Some(2)),
		mini: mini.or(mini.Some<number | null>(1), mini.Some(2)),
	};

	// When: comparing them
	// @ts-expect-error: they differ, so it isn't a true
	const same = infersAlike(different, true);

	// Then: only a false compiles
	const apart = infersAlike(different, false);

	assertEquals([same, apart], [true, false], "each flag should be handed back");
});
