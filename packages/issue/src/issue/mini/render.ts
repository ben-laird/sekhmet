/**
 * `render`: an issue, and the chain of issues that caused it, as plain text.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import type { Issue, IssueWording } from "./core.ts";
import { readCause } from "./shape.ts";

/** One issue's lines: its heading, then its hint and docs, indented. */
function renderOne({
	wording,
	prefix,
}: {
	readonly wording: IssueWording;
	readonly prefix: string;
}): string[] {
	const { code, message, hint, docs } = wording;
	const lines = [`${prefix}${code}: ${message}`];

	if (hint !== undefined) lines.push(`  hint: ${hint}`);
	if (docs !== undefined) lines.push(`  docs: ${docs}`);

	return lines;
}

/**
 * Renders the issue as plain text: a `code: message` heading, then its hint
 * and docs, each on an indented line when present.
 *
 * When the issue's value has a `cause` that is an issue (as
 * {@linkcode wrap} builds), the cause follows on a `caused by` heading, and so
 * on down the chain. Each issue is printed once: the chain stops at an issue
 * it has already printed.
 *
 * A cause is recognized by its shape, as `isIssue` recognizes one,
 * not by `instanceof`, so an issue built by another copy of this package
 * renders too. Each cause is read once, and one whose reads throw ends the
 * chain.
 *
 * @template T The typed facts about the problem
 * @param self The issue to render
 * @returns The issue, and its chain of causes, as lines of text
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, render, wrap } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({
 * 	value: "app.json",
 * 	code: "config/NotFound",
 * 	message: "No config file at `app.json`.",
 * 	hint: "Create one, or run with the default config.",
 * });
 * const loadFailed = wrap(notFound, {
 * 	code: "config/LoadFailed",
 * 	message: "Couldn't load the config.",
 * 	docs: "https://example.com/config",
 * });
 *
 * assertEquals(
 * 	render(loadFailed),
 * 	[
 * 		"config/LoadFailed: Couldn't load the config.",
 * 		"  docs: https://example.com/config",
 * 		"caused by config/NotFound: No config file at `app.json`.",
 * 		"  hint: Create one, or run with the default config.",
 * 	].join("\n"),
 * );
 * ```
 */
export function render<T>(self: Issue<T>): string {
	const params = getStructParams(self);
	const printed = new Set<object>([self]);
	const lines = renderOne({ wording: params, prefix: "" });
	let cause = readCause(params.value);

	while (cause !== undefined && !printed.has(cause.issue)) {
		printed.add(cause.issue);
		lines.push(...renderOne({ wording: cause.params, prefix: "caused by " }));
		cause = readCause(cause.params.value);
	}

	return lines.join("\n");
}
