/**
 * The `assertion-messages` check: every `@std/assert` assertion in a
 * package test, or in the root `tests/`, passes a should-string as its
 * message, so a failure says what the test expected ("1 + 1 should equal
 * 2").
 *
 * Today's failures are ratcheted per file (`ratcheted.ts`); after fixing
 * some, lower the record with `deno task readiness:ratchet`.
 *
 * @module
 */

import type { Finding } from "./finding.ts";
import { importDeclarations } from "./imports.ts";
import { lineAt, type SourceViews } from "./source.ts";

/**
 * Where an assertion takes its message.
 *
 * - `fixed`: always the argument at `index` (0-based)
 * - `by-second-argument`: `assertThrows` and `assertRejects` are overloaded
 *   on their second argument. A string there is the message
 *   (`(fn, msg?)`); anything else is an error class, and the message is
 *   the fourth argument (`(fn, ErrorClass, msgIncludes?, msg?)`)
 */
export type MessageArgument =
	| { kind: "fixed"; index: number }
	| { kind: "by-second-argument"; whenString: number; otherwise: number };

const at = (index: number): MessageArgument => ({ kind: "fixed", index });
const overloaded: MessageArgument = {
	kind: "by-second-argument",
	whenString: 1,
	otherwise: 3,
};

/**
 * Every assertion `@std/assert` 1.0.16 exports, by name, with where it
 * takes its message, read from its signatures. `equal` (a comparison, not
 * an assertion) and `AssertionError` (a class) take none.
 */
export const MESSAGE_ARGUMENTS: Readonly<Record<string, MessageArgument>> = {
	// (expr, msg)
	assert: at(1),
	assertFalse: at(1),
	// (actual, msg?)
	assertExists: at(1),
	// (actual, expected, msg?)
	assertEquals: at(2),
	assertNotEquals: at(2),
	assertStrictEquals: at(2),
	assertNotStrictEquals: at(2),
	assertArrayIncludes: at(2),
	assertStringIncludes: at(2),
	assertObjectMatch: at(2),
	assertMatch: at(2),
	assertNotMatch: at(2),
	assertGreater: at(2),
	assertGreaterOrEqual: at(2),
	assertLess: at(2),
	assertLessOrEqual: at(2),
	// (actual, expectedType, msg?)
	assertInstanceOf: at(2),
	assertNotInstanceOf: at(2),
	// (actual, expected, tolerance?, msg?)
	assertAlmostEquals: at(3),
	// (error, ErrorClass?, msgMatches?, msg?)
	assertIsError: at(3),
	// (msg?)
	fail: at(0),
	unreachable: at(0),
	unimplemented: at(0),
	// (fn, msg?) | (fn, ErrorClass, msgIncludes?, msg?)
	assertThrows: overloaded,
	assertRejects: overloaded,
};

/** A call to a `@std/assert` assertion and its top-level arguments. */
export interface AssertionCall {
	/** The assertion's exported name, whatever it is imported as */
	assertion: string;
	/** Where it takes its message */
	messageArgument: MessageArgument;
	/** Index of the callee in the source */
	index: number;
	/** Each argument's source text from the code view, trimmed */
	args: string[];
}

// `name(`, `ns.name(` or `name<T>(`, not a member of something else
const CALLEE =
	/(?<![\w$.])([A-Za-z_$][\w$]*)(?:\s*\.\s*([A-Za-z_$][\w$]*))?\s*(?:<[^()\n]*>)?\s*\(/g;
const STD_ASSERT = /^(?:jsr:)?@std\/assert(?:@[^/]+)?(?:\/|$)/;

/**
 * The calls to `@std/assert` assertions in a source: through the names it
 * imports (renamed or not) and through a `* as ns` namespace.
 */
export function assertionCalls(views: SourceViews): AssertionCall[] {
	const local = new Map<string, string>();
	const namespaces: string[] = [];
	for (const declaration of importDeclarations(views)) {
		if (!STD_ASSERT.test(declaration.specifier)) continue;
		for (const name of declaration.names) {
			if (!name.typeOnly && name.imported in MESSAGE_ARGUMENTS) {
				local.set(name.local, name.imported);
			}
		}
		if (declaration.namespace !== undefined) {
			namespaces.push(declaration.namespace);
		}
	}

	const calls: AssertionCall[] = [];
	for (const match of views.structure.matchAll(CALLEE)) {
		const [whole, first = "", member] = match;
		const assertion = assertionNamed({ local, namespaces, first, member });
		const messageArgument =
			assertion === undefined ? undefined : MESSAGE_ARGUMENTS[assertion];
		if (assertion === undefined || messageArgument === undefined) continue;
		const open = match.index + whole.length - 1;
		calls.push({
			assertion,
			messageArgument,
			index: match.index,
			args: callArguments({ views, open }),
		});
	}
	return calls;
}

/**
 * The index of the argument a call passes its message in: for an
 * overloaded assertion, decided by whether its second argument is a
 * string.
 */
export function messageIndex(call: AssertionCall): number {
	const spec = call.messageArgument;
	switch (spec.kind) {
		case "fixed":
			return spec.index;
		case "by-second-argument": {
			const second = call.args[1];
			if (second !== undefined && isStringArgument(second)) {
				return spec.whenString;
			}
			return spec.otherwise;
		}
	}
}

/**
 * Whether an argument is a string: a string or template literal, or an
 * expression that starts with one (`"a" + b`).
 */
export function isStringArgument(arg: string): boolean {
	return /^["'`]/.test(arg);
}

/**
 * Every `@std/assert` assertion in a test passes its message argument as a
 * string ({@linkcode isStringArgument}), at the position its signature
 * puts it ({@linkcode MESSAGE_ARGUMENTS}).
 */
export function checkAssertionMessages({
	path,
	text,
	views,
}: {
	path: string;
	text: string;
	views: SourceViews;
}): Finding[] {
	return assertionCalls(views).flatMap((call): Finding[] => {
		const finding = (message: string): Finding[] => {
			return [
				{
					check: "assertion-messages",
					file: path,
					line: lineAt({ text, index: call.index }),
					message,
				},
			];
		};
		if (call.args.some((arg) => arg.startsWith("..."))) {
			return finding(
				`${call.assertion} spreads its arguments, so its message can't be checked; pass them, and a should-string, explicitly`,
			);
		}
		const index = messageIndex(call);
		const message = call.args[index];
		const position = `${ordinal(index + 1)} argument`;
		if (message === undefined) {
			return finding(
				`${call.assertion} has no message; pass a should-string ("… should …") as its ${position}`,
			);
		}
		if (!isStringArgument(message)) {
			return finding(
				`${call.assertion}'s ${position}, its message, is not a string; pass a should-string ("… should …")`,
			);
		}
		return [];
	});
}

/**
 * The top-level arguments of the call whose `(` is at `open`, trimmed, with
 * a trailing comma's empty argument dropped. Commas nest in brackets and in
 * a generic's `<…>` that a call or `new` follows (`new Map<K, V>()`).
 */
function callArguments({
	views,
	open,
}: {
	views: SourceViews;
	open: number;
}): string[] {
	const { structure, code } = views;
	const args: string[] = [];
	let depth = 0;
	let from = open + 1;
	for (let i = open; i < structure.length; i++) {
		const c = structure.charAt(i);
		if ("([{".includes(c)) {
			depth++;
		} else if (")]}".includes(c)) {
			depth--;
			if (depth === 0) {
				args.push(code.slice(from, i));
				break;
			}
		} else if (c === "<" && /[\w$]/.test(structure.charAt(i - 1))) {
			i = genericEnd({ structure, open: i }) ?? i;
		} else if (c === "," && depth === 1) {
			args.push(code.slice(from, i));
			from = i + 1;
		}
	}
	const trimmed = args.map((arg) => arg.trim());
	if (trimmed.at(-1) === "") trimmed.pop();
	return trimmed;
}

/**
 * The index of the `>` closing a generic's type arguments that open at
 * `open`, when a `(` follows it; otherwise `undefined`, as `<` is then a
 * comparison.
 */
function genericEnd({
	structure,
	open,
}: {
	structure: string;
	open: number;
}): number | undefined {
	let depth = 0;
	for (let i = open; i < structure.length; i++) {
		const c = structure.charAt(i);
		if (c === "<") {
			depth++;
		} else if (c === ">" && structure.charAt(i - 1) !== "=") {
			depth--;
			if (depth === 0) {
				return /^\s*\(/.test(structure.slice(i + 1)) ? i : undefined;
			}
		} else if (";{}".includes(c)) {
			return undefined;
		}
	}
	return undefined;
}

/**
 * The assertion a callee names: an imported name (`assertEquals`, or its
 * local alias), or an assertion read off a `* as ns` namespace.
 */
function assertionNamed({
	local,
	namespaces,
	first,
	member,
}: {
	local: ReadonlyMap<string, string>;
	namespaces: readonly string[];
	first: string;
	member: string | undefined;
}): string | undefined {
	if (member === undefined) return local.get(first);
	if (namespaces.includes(first)) return member;
	return undefined;
}

const SUFFIXES: readonly string[] = ["th", "st", "nd", "rd"];

/** `1st`, `2nd`, `3rd`, `4th`: argument positions go no higher. */
function ordinal(n: number): string {
	return `${n}${SUFFIXES[n] ?? "th"}`;
}
