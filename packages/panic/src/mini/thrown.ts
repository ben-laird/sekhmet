/**
 * Reading values that were thrown. Anything can be thrown, so each read here
 * survives a getter or a Proxy trap that throws.
 *
 * @module
 */

import { isIssue } from "@sekhmet/issue/issue/mini/predicates";
import { render } from "@sekhmet/issue/issue/mini/render";
import { Panic } from "./core.ts";

/** What a thrown value says about itself, as text. */
export interface ThrownDescription {
	/** Its name and message, such as `TypeError: boom`, or a primitive's text. */
	readonly message: string;
	/** The value's own stack frames, when it has any. */
	readonly frames: string | undefined;
}

/** Whether `value` is an object or a function, so it has an identity. */
export function isObjectLike(value: unknown): value is object {
	return (
		(typeof value === "object" && value !== null) || typeof value === "function"
	);
}

/**
 * Whether a `Panic` class (or a subclass) built `value`: the one re-exported
 * here, or another copy of primordials'. `Panic`'s own `instanceof` check never
 * throws, and takes no Proxy of a panic or look-alike for one.
 */
export function isPanic(value: unknown): value is Panic<unknown> {
	return value instanceof Panic;
}

/**
 * What a panic's report prints after its text, since the text can't show
 * it: an issue cause, rendered, or another cause that is an object with no
 * stack of its own, for the console to format.
 */
export type UnshownCause =
	| { readonly kind: "Issue"; readonly text: string }
	| { readonly kind: "Object"; readonly cause: object };
// {}

/**
 * What a panic's report should print after its text: its cause rendered when
 * it is an issue (from any copy of `@sekhmet/issue`), or handed over when it
 * is an object with no stack of its own. It never throws.
 */
export function unshownCauseOf(payload: unknown): UnshownCause | undefined {
	try {
		if (!isPanic(payload)) return undefined;
		const { cause } = payload;
		// Both are total: an issue whose reads throw renders as unreadable
		if (isIssue(cause)) return { kind: "Issue", text: render(cause) };
		if (!isObjectLike(cause)) return undefined;
		if (describeThrown(cause).frames !== undefined) return undefined;

		return { kind: "Object", cause };
	} catch {
		// A subclass's `cause` can be a getter that throws
		return undefined;
	}
}

/** Describes a thrown value, reading an error-like one's name and stack. */
export function describeThrown(thrown: unknown): ThrownDescription {
	if (!isObjectLike(thrown)) {
		return {
			message: thrown === "" ? "an empty string" : String(thrown),
			frames: undefined,
		};
	}

	const message = readString({ from: thrown, key: "message" });
	if (message === undefined) {
		return { message: tagOf(thrown), frames: undefined };
	}
	const name = readString({ from: thrown, key: "name" }) ?? "";
	const stack = readString({ from: thrown, key: "stack" }) ?? "";
	const frames = framesOf({ stack, message }).trimEnd();
	const header = [name, message].filter((part) => part !== "").join(": ");

	return {
		message: header === "" ? tagOf(thrown) : header,
		frames: frames === "" ? undefined : frames,
	};
}

/**
 * Drops the header V8 and Bun put at the top of a stack. It is found by the
 * message, not by line, so a multi-line message is dropped whole, and not by
 * the name, which Bun records as `Error` for a subclass with a name getter.
 */
export function framesOf({
	stack,
	message,
}: {
	readonly stack: string;
	readonly message: string;
}): string {
	if (message === "") {
		const [first = "", ...rest] = stack.split("\n");
		return /^\s+at |@/.test(first) ? stack : rest.join("\n");
	}
	const marker = `: ${message}`;
	const at = stack.indexOf(marker);
	if (at < 0 || stack.slice(0, at).includes("\n")) return stack;

	return stack.slice(at + marker.length).replace(/^\n/, "");
}

/** An `Error`'s stack; `undefined` for anything else, or an unreadable one. */
export function stackOf(thrown: unknown): string | undefined {
	try {
		if (!(thrown instanceof Error)) return undefined;

		return readString({ from: thrown, key: "stack" });
	} catch {
		return undefined;
	}
}

/** A property that holds a string; `undefined` when it doesn't or can't be read. */
function readString({
	from,
	key,
}: {
	readonly from: object;
	readonly key: string;
}): string | undefined {
	try {
		const value: unknown = Reflect.get(from, key);
		return typeof value === "string" ? value : undefined;
	} catch {
		return undefined;
	}
}

/** An object's tag, such as `[object Object]`. */
function tagOf(value: object): string {
	try {
		return Object.prototype.toString.call(value);
	} catch {
		return "an unreadable object";
	}
}
