/**
 * `render`: an issue, and the chain of issues that caused it, as plain text.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { value } from "./accessors.ts";
import { type Issue, isIssue } from "./core.ts";

/** The issue in a value's `cause` field, if it holds one. */
function causeOf(held: unknown): Issue<unknown> | undefined {
	if (typeof held !== "object" || held === null || !("cause" in held)) {
		return undefined;
	}

	return isIssue(held.cause) ? held.cause : undefined;
}

/** One issue's lines: its heading, then its hint and docs, indented. */
function renderOne({
	self,
	prefix,
}: {
	readonly self: Issue<unknown>;
	readonly prefix: string;
}): string[] {
	const { code, message, hint, docs } = getStructParams(self);
	const lines = [`${prefix}${code}: ${message}`];

	if (hint !== undefined) lines.push(`  hint: ${hint}`);
	if (docs !== undefined) lines.push(`  docs: ${docs}`);

	return lines;
}

/**
 * Renders the issue as plain text: a `code: message` heading, then its hint
 * and docs, each on an indented line. A `cause` in its value that is an issue
 * follows on a `caused by` heading, and so on down the chain, each issue once.
 *
 * @template T The typed facts about the problem
 * @param self The issue to render
 * @returns The issue, and its chain of causes, as lines of text
 */
export function render<T>(self: Issue<T>): string {
	const printed = new Set<unknown>([self]);
	const lines = renderOne({ self, prefix: "" });
	let cause = causeOf(value(self));

	while (cause !== undefined && !printed.has(cause)) {
		printed.add(cause);
		lines.push(...renderOne({ self: cause, prefix: "caused by " }));
		cause = causeOf(value(cause));
	}

	return lines.join("\n");
}
