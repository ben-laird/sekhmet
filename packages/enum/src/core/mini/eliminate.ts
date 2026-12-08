/**
 * Narrowing an enum by ruling variants out: the complement of the `isolate`
 * functions, as type guards, assertions, inspectors and iterators.
 *
 * @module
 */

import { type Issue, issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { block } from "@sekhmet/primordials/scoping";
import { getStructParams } from "@sekhmet/primordials/struct";
import type { Eliminate, Enum, SomeVariant, Values } from "./core.ts";
import { union, unionKinds } from "./exit.ts";

/**
 * The facts of an `enum/ForbiddenVariant` issue: the kinds an assert guard
 * ruled out, the enum it was given, of one of them, and, when the variant
 * found holds a payload, that payload as the `cause`. Read it from a caught
 * panic's cause with `@sekhmet/issue`'s `readIssue`, then `value`.
 *
 * @template T The enum's variants
 * @template K The kinds ruled out
 */
export interface ForbiddenVariantInfo<T extends SomeVariant, K extends T[0]> {
	/** The kinds ruled out, as an array */
	readonly forbidden: readonly K[];
	/** The enum found, of one of them */
	readonly actual: Enum<T>;
	/** The payload of the variant found; absent when it holds none */
	readonly cause?: Values<T>;
}

/** Describes an enum of a kind an assert guard ruled out. */
function forbiddenVariant<T extends SomeVariant, K extends T[0]>({
	forbidden,
	actual,
}: {
	readonly forbidden: readonly K[];
	readonly actual: Enum<T>;
}): Issue<ForbiddenVariantInfo<T, K>> {
	const facts = block((): ForbiddenVariantInfo<T, K> => {
		if (getStructParams(actual).variant.length > 1) {
			return { forbidden, actual, cause: union(actual) };
		}

		return { forbidden, actual };
	});

	return issue({
		value: facts,
		code: "enum/ForbiddenVariant",
		message: `Expected anything but ${forbidden.join(" or ")}, found ${unionKinds(actual)}.`,
	});
}

/**
 * Type guard to check if an enum does NOT match a specific variant kind.
 * @param self The enum to check
 * @param kind The variant kind to exclude
 * @returns True if the enum is NOT of the specified kind, narrowing the type accordingly
 */
export function eliminate<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kind: K,
): self is Enum<Eliminate<T, K>> {
	return unionKinds(self) !== kind;
}

/**
 * Type guard to check if an enum does NOT match any of the specified variant kinds.
 * @param self The enum to check
 * @param kinds Set of variant kinds to exclude
 * @returns True if the enum doesn't match any of the provided kinds
 */
export function eliminateAll<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kinds: ReadonlySet<K>,
): self is Enum<Eliminate<T, K>> {
	for (const kind of kinds) {
		if (!eliminate(self, kind)) return false;
	}

	return true;
}

/**
 * Asserts that an enum is NOT of a specific variant kind, panicking if it is.
 * @param self The enum to assert
 * @param kind The variant kind that should not match
 * @param message Optional custom panic message
 * @throws {Panic} If the enum is of the specified kind: a `Panic` named
 * `Panic (enum/ForbiddenVariant)`, with `message` (or one naming the kind)
 * as its message, and as its cause an issue of code `enum/ForbiddenVariant`
 * whose value is `{ forbidden: [kind], actual: self }`, with
 * `cause`, the payload of the variant found, when it holds one
 */
export function assertEliminated<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kind: K,
	message?: string,
): asserts self is Enum<Eliminate<T, K>> {
	if (eliminate(self, kind)) return;

	const panicMessage = message ?? `Enum should not be ${kind}`;

	raiseToPanic(forbiddenVariant({ forbidden: [kind], actual: self }), {
		message: panicMessage,
	});
}

/**
 * Asserts that an enum doesn't match any of the specified variant kinds, panicking if it does.
 * @param self The enum to assert
 * @param kinds Set of variant kinds that should not match
 * @param message Optional custom panic message
 * @throws {Panic} If the enum matches any of the specified kinds: a `Panic`
 * named `Panic (enum/ForbiddenVariant)`, with `message` (or one naming the
 * kinds) as its message, and as its cause an issue of code
 * `enum/ForbiddenVariant` whose value is
 * `{ forbidden: [...kinds], actual: self }`, with
 * `cause`, the payload of the variant found, when it holds one
 */
export function assertAllEliminated<
	T extends SomeVariant,
	const K extends T[0],
>(
	self: Enum<T>,
	kinds: ReadonlySet<K>,
	message?: string,
): asserts self is Enum<Eliminate<T, K>> {
	if (eliminateAll(self, kinds)) return;

	const panicMessage = (() => {
		if (message) return message;

		const expectedKinds = kinds.values().reduce((acc, kind, idx) => {
			if (idx === 0) return kind;

			return `${acc}, or ${kind}`;
		}, "");

		return `Enum should not be any one of ${expectedKinds}, but it was ${unionKinds(self)}`;
	})();

	raiseToPanic(forbiddenVariant({ forbidden: [...kinds], actual: self }), {
		message: panicMessage,
	});
}

/**
 * Executes an inspector function if the enum does NOT match the specified variant kind.
 * @param self The enum to inspect
 * @param kind The variant kind to exclude
 * @param inspector Function to execute with the variant's value if the kind doesn't match
 */
export function inspectEliminated<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kind: K,
	inspector: (value: Values<Eliminate<T, K>>) => void,
): void {
	if (eliminate(self, kind)) {
		inspector(union(self));
	}
}

/**
 * Executes an inspector function if the enum doesn't match any of the specified variant kinds.
 * @param self The enum to inspect
 * @param kinds Set of variant kinds to exclude
 * @param inspector Function to execute with the variant if none of the kinds match
 */
export function inspectAllEliminated<
	T extends SomeVariant,
	const K extends T[0],
>(
	self: Enum<T>,
	kinds: ReadonlySet<K>,
	inspector: (value: Eliminate<T, K>) => void,
): void {
	if (eliminateAll(self, kinds)) {
		inspector(getStructParams(self).variant);
	}
}

/**
 * Generator that yields the enum's value if it does NOT match the specified variant kind.
 * @param self The enum to check
 * @param kind The variant kind to exclude
 * @yields The variant's value if the kind doesn't match
 */
export function* iterEliminated<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kind: K,
): Generator<Values<Eliminate<T, K>>, void> {
	if (eliminate(self, kind)) {
		yield union(self);
	}
}

/**
 * Generator that yields the enum if it doesn't match any of the specified variant kinds.
 * @param self The enum to check
 * @param kinds Set of variant kinds to exclude
 * @yields The enum if none of the kinds match
 */
export function* iterAllEliminated<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kinds: ReadonlySet<K>,
): Generator<Enum<Eliminate<T, K>>, void> {
	if (eliminateAll(self, kinds)) {
		yield self;
	}
}
