/**
 * The boolean word lists shared by `stringbool` and `boolean`'s strict
 * coercion. Not part of the public API beyond the constants `stringbool`
 * re-exports.
 *
 * @module
 */

import { issue as panicCause } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";

/** The words `stringbool` reads as `true` by default. */
export const STRINGBOOL_TRUTHY: readonly string[] = Object.freeze([
	"true",
	"1",
	"yes",
	"on",
	"y",
	"enabled",
]);

/** The words `stringbool` reads as `false` by default. */
export const STRINGBOOL_FALSY: readonly string[] = Object.freeze([
	"false",
	"0",
	"no",
	"off",
	"n",
	"disabled",
]);

/** The word lists read as each boolean. */
export interface Words {
	/** The words read as `true`. */
	readonly truthy?: readonly string[];
	/** The words read as `false`. */
	readonly falsy?: readonly string[];
}

/**
 * Reads a text as a boolean: `true` for a truthy word, `false` for a falsy
 * one, `undefined` for any other.
 */
export type ReadWord = (text: string) => boolean | undefined;

/**
 * A word list's normal forms, trimmed and lower-cased. Panics with a
 * `schema/InvalidWord` issue holding `{ word }` on a word that isn't a
 * string, which only code past the types can pass.
 */
function normalWords(words: readonly string[]): ReadonlySet<string> {
	return new Set(
		words.map((word: unknown) => {
			if (typeof word !== "string") return raiseInvalidWord(word);

			return word.trim().toLowerCase();
		}),
	);
}

/** The facts of a `schema/InvalidWord` issue: the word that isn't a string. */
interface InvalidWordInfo {
	readonly word: unknown;
}

/**
 * The facts of a `schema/AmbiguousWords` issue: the words in both lists,
 * trimmed and lowercased.
 */
interface AmbiguousWordsInfo {
	readonly words: readonly string[];
}

/** Panics with a `schema/InvalidWord` issue whose value is `{ word }`. */
function raiseInvalidWord(word: unknown): never {
	const invalidWord = panicCause<InvalidWordInfo>({
		value: { word },
		code: "schema/InvalidWord",
		message: "A stringbool word must be a string.",
	});

	return raiseToPanic(invalidWord, {
		message: `stringbool words must be strings, got ${describeThrown(word)}`,
	});
}

/**
 * Builds the reader for two word lists (the defaults when absent). The text
 * is trimmed and matched ignoring case. Panics with a `schema/AmbiguousWords`
 * issue holding the shared words, trimmed and lowercased, when a word is in
 * both lists, since it could mean either boolean.
 */
export function wordReader(words: Words | undefined): ReadWord {
	const truthy = normalWords(words?.truthy ?? STRINGBOOL_TRUTHY);
	const falsy = normalWords(words?.falsy ?? STRINGBOOL_FALSY);
	const shared = [...truthy].filter((word) => falsy.has(word));
	if (shared.length > 0) {
		const ambiguousWords = panicCause<AmbiguousWordsInfo>({
			value: { words: shared },
			code: "schema/AmbiguousWords",
			message: "A stringbool word is both truthy and falsy.",
		});

		raiseToPanic(ambiguousWords, {
			message: `stringbool words are both truthy and falsy: ${shared.map(describeThrown).join(", ")}`,
		});
	}

	return (text) => {
		const word = text.trim().toLowerCase();
		if (truthy.has(word)) return true;
		if (falsy.has(word)) return false;

		return undefined;
	};
}
