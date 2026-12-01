/**
 * The descriptive {@linkcode Issue} class, the {@linkcode issue} constructor
 * and the {@linkcode isIssue} guard.
 *
 * @module
 */

import { Struct, struct } from "@sekhmet/primordials/struct";

/**
 * The issue mark: an own property every issue carries, registered
 * (`Symbol.for`) so that every copy of this package finds it.
 *
 * The number is the version of the mark's contract, which is that the struct's
 * params hold a `code`, a `message`, a `value`, and maybe a `hint` and `docs`.
 */
const issueMark: unique symbol = /* @__PURE__ */ Symbol.for("@sekhmet/issue@1");

/**
 * The words that describe an issue to a person: a permanent `code`, a
 * `message`, and an optional `hint` and `docs` link.
 */
export interface IssueWording {
	/** The issue's permanent name, such as `config/NotFound` */
	readonly code: string;
	/** What went wrong, in a sentence */
	readonly message: string;
	/** What to do about it */
	readonly hint?: string;
	/** A link to more about it */
	readonly docs?: string;
}

/**
 * What an {@linkcode Issue} is: its wording, and the typed facts.
 *
 * @template T The typed facts about the problem
 */
export interface IssueParams<T> extends IssueWording {
	/** The typed facts about the problem */
	readonly value: T;
}

/**
 * A description of something that went wrong: a permanent `code`, a
 * `message`, an optional `hint` and `docs` link, and a `value`, the typed
 * facts. It has no state, so it never changes and is covariant in `T`.
 *
 * A cause is not a field: an issue caused by another holds it in its value,
 * as in `Issue<{ readonly cause: Issue<Path> }>`. `wrap` builds that shape,
 * and `render` follows it.
 *
 * @template T The typed facts about the problem
 */
export class Issue<out T> extends Struct<IssueParams<T>> {
	/**
	 * Creates an issue. Prefer {@linkcode issue}.
	 *
	 * @param params The issue's value and wording
	 */
	constructor(params: IssueParams<T>) {
		super(params);
		Reflect.defineProperty(this, issueMark, { value: true });
	}
}

/**
 * Creates an issue holding `value`, with the given wording.
 *
 * @template T The typed facts about the problem
 * @param params The issue's value and wording
 * @returns A new issue
 */
export function issue<T>(params: IssueParams<T>): Issue<T> {
	return new Issue(params);
}

/**
 * Whether a value is an issue, this copy's or that of another copy of the
 * package, which `instanceof Issue` doesn't recognize. It reads the issue's
 * mark and the struct key, both of which copies share.
 *
 * @param candidate Any value
 * @returns Whether it is an issue
 */
export function isIssue(candidate: unknown): candidate is Issue<unknown> {
	return (
		typeof candidate === "object" &&
		candidate !== null &&
		Object.hasOwn(candidate, issueMark) &&
		Object.hasOwn(candidate, struct)
	);
}
