/**
 * Reading an issue by its shape, so an issue built by another copy of this
 * package is read too. Internal: `isIssue` and `render` read through it.
 *
 * @module
 */

import { struct } from "@sekhmet/primordials/struct";
import type { IssueParams } from "./core.ts";

/** Whether `value` is a non-null object, which is all that can hold a field. */
function isObjectLike(value: unknown): value is object {
	return typeof value === "object" && value !== null;
}

/** Whether `value` is a string, or absent. */
function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === "string";
}

/**
 * A snapshot of what `held` holds as an issue, or `undefined` when it isn't
 * one. Each field is read once, so a getter or Proxy can't answer one way
 * here and another later; a read that throws means it isn't an issue.
 *
 * The struct key is shared by every copy of primordials with the same layout,
 * and enums, vows and effects use it too, so the params' shape decides: a
 * string `code` and `message`, a `value` field, and a `hint` and `docs` that
 * are strings when present.
 *
 * @param held Any value
 * @returns The issue's params, read once, or `undefined`
 */
export function readIssue(held: unknown): IssueParams<unknown> | undefined {
	if (!isObjectLike(held)) return undefined;

	try {
		const params: unknown = Reflect.get(held, struct);
		if (!isObjectLike(params) || !Reflect.has(params, "value")) {
			return undefined;
		}

		const code: unknown = Reflect.get(params, "code");
		const message: unknown = Reflect.get(params, "message");
		const hint: unknown = Reflect.get(params, "hint");
		const docs: unknown = Reflect.get(params, "docs");
		const value: unknown = Reflect.get(params, "value");

		if (typeof code !== "string" || typeof message !== "string") {
			return undefined;
		}
		if (!isOptionalString(hint) || !isOptionalString(docs)) return undefined;

		return {
			code,
			message,
			value,
			...(hint === undefined ? {} : { hint }),
			...(docs === undefined ? {} : { docs }),
		};
	} catch {
		// A Proxy trap or a getter threw: whatever it is, it isn't an issue
		return undefined;
	}
}

/** An issue found in a `cause` field: the object itself, and its params. */
export interface FoundCause {
	/** The cause, compared by identity to stop at a repeat */
	readonly issue: object;
	/** Its params, read once */
	readonly params: IssueParams<unknown>;
}

/**
 * The issue in `held`'s `cause` field, read as {@linkcode readIssue} reads
 * one, or `undefined` when there is none.
 *
 * @param held An issue's value
 * @returns The cause and its params, or `undefined`
 */
export function readCause(held: unknown): FoundCause | undefined {
	if (!isObjectLike(held)) return undefined;

	try {
		const cause: unknown = Reflect.get(held, "cause");
		const params = readIssue(cause);
		if (params === undefined || !isObjectLike(cause)) return undefined;

		return { issue: cause, params };
	} catch {
		// A Proxy trap or a getter threw: there is no cause to follow
		return undefined;
	}
}
