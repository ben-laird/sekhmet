/**
 * Reading an issue by its shape, so an issue built by another copy of this
 * package is read too. Internal: `readIssue`, `isIssue`, `render` and
 * `raiseToPanic` read through it.
 *
 * @module
 */

import { struct } from "@sekhmet/primordials/struct";
import type { IssueParams } from "./core.ts";

/**
 * The most causes `render` follows below the issue it renders. A `cause`
 * getter can hand out a new issue on every read, so a chain need not repeat;
 * past this many, `render` prints {@linkcode TRUNCATED} and stops.
 */
export const MAX_CAUSES = 100;

/** The line `render` ends a chain with when it stops at {@linkcode MAX_CAUSES}. */
export const TRUNCATED = "…";

/**
 * What `render` prints for an issue it can't read: one typed as an issue
 * whose struct, read once, has no issue's shape, or whose reads throw.
 */
export const UNREADABLE_ISSUE = "<an issue that couldn't be read>";

/**
 * The message of a panic `raiseToPanic` raises from an issue it can't read,
 * when the caller gives none.
 */
export const UNREADABLE_ISSUE_RAISED =
	"An issue that couldn't be read was raised to a panic.";

/** Whether `value` is a non-null object, which is all that can hold a field. */
function isObjectLike(value: unknown): value is object {
	return typeof value === "object" && value !== null;
}

/** Whether `value` is a string, or absent. */
function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === "string";
}

/**
 * A snapshot of the params `held` holds as an issue, or `undefined` when it
 * isn't one. Each field is read once, into a new plain object, so a getter or
 * Proxy can't answer one way here and another to whoever uses the snapshot;
 * a read that throws means it isn't an issue.
 *
 * The struct key is shared by every copy of primordials with the same layout,
 * and enums, vows and effects use it too, so the params' shape decides: a
 * string `code` and `message`, a `value` field, and a `hint` and `docs` that
 * are strings when present. That is the layout of issue 0.6.0 and later;
 * earlier issues held a `state` and no `value`, and are not read.
 *
 * @param held Any value
 * @returns The issue's params, read once, or `undefined`
 */
export function readParams(held: unknown): IssueParams<unknown> | undefined {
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
 * The issue in `held`'s `cause` field, read as {@linkcode readParams} reads
 * one, or `undefined` when there is none. The field is read once.
 *
 * @param held An issue's value
 * @returns The cause and its params, or `undefined`
 */
export function readCause(held: unknown): FoundCause | undefined {
	if (!isObjectLike(held)) return undefined;

	try {
		const cause: unknown = Reflect.get(held, "cause");
		const params = readParams(cause);
		if (params === undefined || !isObjectLike(cause)) return undefined;

		return { issue: cause, params };
	} catch {
		// A Proxy trap or a getter threw: there is no cause to follow
		return undefined;
	}
}
