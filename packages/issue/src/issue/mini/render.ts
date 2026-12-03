/**
 * `render`: an issue, and the chain of issues that caused it, as plain text.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { Issue } from "./core.ts";

/** The issue in a value's `cause` field, if it holds one. */
function causeOf(held: unknown): Issue<unknown> | undefined {
	if (typeof held !== "object" || held === null || !("cause" in held)) {
		return undefined;
	}

	return held.cause instanceof Issue ? held.cause : undefined;
}

/** One issue's lines: its heading, then its hint and docs, indented. */
function renderOne<T>({
	self,
	prefix,
}: {
	readonly self: Issue<T>;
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
 * and docs, each on an indented line when present.
 *
 * When the issue's value has a `cause` that is an issue (as
 * {@linkcode wrap} builds), the cause follows on a `caused by` heading, and so
 * on down the chain. Each issue is printed once: the chain stops at an issue
 * it has already printed.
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
	const printed = new Set<unknown>([self]);
	const lines = renderOne({ self, prefix: "" });
	let cause = causeOf(getStructParams(self).value);

	while (cause !== undefined && !printed.has(cause)) {
		printed.add(cause);
		lines.push(...renderOne({ self: cause, prefix: "caused by " }));
		cause = causeOf(getStructParams(cause).value);
	}

	return lines.join("\n");
}
