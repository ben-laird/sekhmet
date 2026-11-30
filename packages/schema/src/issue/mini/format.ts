/**
 * A default English message for a {@linkcode SchemaIssue}:
 * {@linkcode formatIssue}.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini/exit";
import type { Origin, SchemaIssue } from "./core.ts";

/** Renders a value the way a message quotes it. */
function formatValue(value: unknown): string {
	switch (typeof value) {
		case "string":
			return JSON.stringify(value);
		case "bigint":
			return `${value}n`;
		case "symbol":
			return value.toString();
		case "object":
			return value instanceof Date ? value.toISOString() : String(value);
		default:
			return String(value);
	}
}

const COUNTED: Partial<Record<Origin, string>> = {
	string: "characters",
	array: "items",
	set: "items",
	map: "entries",
};

function formatBound({
	origin,
	comparison,
	limit,
}: {
	origin: Origin;
	comparison: string;
	limit: unknown;
}): string {
	const unit = COUNTED[origin];

	return unit === undefined
		? `${origin} to be ${comparison} ${formatValue(limit)}`
		: `${origin} to have ${comparison} ${formatValue(limit)} ${unit}`;
}

/**
 * Renders a default English message for a {@linkcode SchemaIssue}. The
 * message describes the issue alone; its location (an `Issues`
 * path) is the caller's to add.
 *
 * @param issue The issue to describe
 * @returns The message
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { formatIssue, TooSmall } from "@sekhmet/schema/issue/mini";
 *
 * const issue = TooSmall({ input: [], origin: "array", minimum: 1, inclusive: true });
 * assertEquals(formatIssue(issue), "Too small: expected array to have >= 1 items");
 * ```
 */
export function formatIssue(issue: SchemaIssue): string {
	return match(issue)({
		InvalidType: ({ expected, received }) =>
			`Expected ${expected}, received ${received}`,
		InvalidValue: ({ expected }) =>
			expected.length === 1
				? `Expected ${formatValue(expected[0])}`
				: `Expected one of ${expected.map(formatValue).join(", ")}`,
		InvalidFormat: ({ format, pattern }) =>
			pattern === undefined
				? `Invalid ${format}`
				: `Invalid ${format}: must match ${pattern}`,
		TooSmall: ({ origin, minimum, inclusive }) =>
			`Too small: expected ${formatBound({ origin, comparison: inclusive ? ">=" : ">", limit: minimum })}`,
		TooBig: ({ origin, maximum, inclusive }) =>
			`Too big: expected ${formatBound({ origin, comparison: inclusive ? "<=" : "<", limit: maximum })}`,
		NotMultipleOf: ({ divisor }) =>
			`Expected a multiple of ${formatValue(divisor)}`,
		UnknownKey: ({ key }) => `Unknown key ${formatValue(key)}`,
		InvalidUnion: () => "Invalid input: no union branch matched",
		Custom: ({ message }) => message,
	});
}
