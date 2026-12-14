/**
 * Internal: the misuse panics atum raises, each caused by an issue.
 * `atum/RunawayFlush` lives with the flush, in `flush.ts`.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";

/**
 * Panics with `atum/WriteInMemo`: a memo's compute wrote a signal.
 *
 * @returns Never
 */
export function writeInMemo(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/WriteInMemo",
			message: "A memo's compute wrote a signal.",
			hint: "A memo derives a value from what it reads; write signals from an effect, or from outside the graph.",
		}),
	);
}

/**
 * Panics with `atum/CircularMemo`: a memo's compute read a memo in a cycle
 * with it, itself or one still refreshing below it.
 *
 * @returns Never
 */
export function circularMemo(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/CircularMemo",
			message: "A memo's compute read a memo in a cycle with it.",
			hint: "A memo's sources must not lead back to it; break the cycle with a signal an effect writes.",
		}),
	);
}

/**
 * Panics with `atum/Unowned`: an effect was made with no owner.
 *
 * @returns Never
 */
export function unowned(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/Unowned",
			message: "An effect or an eager memo was made with no owner.",
			hint: "Make it inside root's run, or inside another effect's run; a memo's compute owns nothing.",
		}),
	);
}

/** The facts of an `atum/NotPlainData` issue. */
export interface NotPlainDataInfo {
	/** Where the value sits, from the store's root `$` (`$.cart.items[2]`). */
	readonly path: string;
	/** What was found there instead of plain data (`a Map`, `a cycle`). */
	readonly found: string;
}

/**
 * Panics with `atum/NotPlainData`: a store was given something other than
 * plain data.
 *
 * @param info Where, and what was found
 * @returns Never
 */
export function notPlainData(info: NotPlainDataInfo): never {
	return raiseToPanic(
		issue<NotPlainDataInfo>({
			value: info,
			code: "atum/NotPlainData",
			message: "A store was given something other than plain data.",
			hint: "A store holds primitives, plain objects and dense arrays of own enumerable data properties; parse outside data with a schema first.",
		}),
		{ message: `${info.found} at ${info.path}` },
	);
}

/** The facts of an `atum/ReaderWrite` issue. */
export interface ReaderWriteInfo {
	/** Where the write was aimed, from the store's root `$`. */
	readonly path: string;
}

/**
 * Panics with `atum/ReaderWrite`: a write through a store's read-only view.
 *
 * @param info Where the write was aimed
 * @returns Never
 */
export function readerWrite(info: ReaderWriteInfo): never {
	return raiseToPanic(
		issue<ReaderWriteInfo>({
			value: info,
			code: "atum/ReaderWrite",
			message: "A store's read-only view was written.",
			hint: "Write through the store's writer, in an update's draft.",
		}),
		{ message: `a write to ${info.path} through a store's view` },
	);
}

/**
 * Panics with `atum/DraftEscaped`: a draft was used after its recipe
 * returned.
 *
 * @returns Never
 */
export function draftEscaped(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/DraftEscaped",
			message: "A store's draft was used after its recipe returned.",
			hint: "A draft lives only while its recipe runs, synchronously; read the store again, or start another update.",
		}),
	);
}

/**
 * Panics with `atum/NestedUpdate`: a store was updated from its own
 * update's recipe.
 *
 * @returns Never
 */
export function nestedUpdate(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/NestedUpdate",
			message: "A store was updated from inside its own update's recipe.",
			hint: "Make every change in the one draft the recipe was given.",
		}),
	);
}

/**
 * Panics with `atum/AsyncRecipe`: an update's recipe returned a thenable,
 * whose writes after an `await` would land on a dead draft.
 *
 * @returns Never
 */
export function asyncRecipe(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/AsyncRecipe",
			message:
				"A store's update recipe returned a thenable; it must be synchronous.",
			hint: "Await first, then update with what you awaited: an update commits when its recipe returns.",
		}),
	);
}

/**
 * Panics with `atum/AsyncEffect`: an effect's body returned a thenable,
 * whose reads after an `await` would go untracked and whose throws would
 * be lost.
 *
 * @returns Never
 */
export function asyncEffect(): never {
	return raiseToPanic(
		issue<undefined>({
			value: undefined,
			code: "atum/AsyncEffect",
			message: "An effect's body returned a thenable; it must be synchronous.",
			hint: "Start async work from the body without returning it, and write what it settles to a signal: an effect tracks only what its body reads before it returns.",
		}),
	);
}
