/**
 * The panic every workflow helper throws: a {@linkcode Panic} whose cause is
 * an issue with the helper's code, such as `workflow/Todo`, holding what the
 * helper was told as the issue's value. The `is…Panic` guards recognize it by
 * that code, so they recognize another copy's panics too.
 *
 * @module
 */

import {
	code as codeOf,
	value as issueValue,
} from "@sekhmet/issue/issue/mini/accessors";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/panic/mini/core";
import { type InfoShape, matchesShape } from "./info-shape.ts";

/**
 * The code of the issue a workflow helper's panic carries. The panic is named
 * after it, so it surfaces as `Panic (workflow/Todo)` and so on.
 */
export type WorkflowCode =
	| "workflow/Todo"
	| "workflow/Unimplemented"
	| "workflow/Unreachable"
	| "workflow/Invariant";
// {}

/**
 * Panics with an issue of `code` as the cause: the issue's message is the
 * one-line `header`, its value is `value`, and the panic's message is the
 * full `message`, as the helper built it.
 *
 * @param params.code The helper's code
 * @param params.header What went wrong, in a sentence: the message's first line
 * @param params.message The panic's message, header included
 * @param params.value What the helper was told, the issue's value
 * @returns Never; it always panics
 */
export function raiseWorkflowPanic<T>({
	code,
	header,
	message,
	value,
}: {
	code: WorkflowCode;
	header: string;
	message: string;
	value: T;
}): never {
	return raiseToPanic(issue({ code, message: header, value }), { message });
}

/**
 * Whether `value` is a `Panic` (of any copy) whose cause is an issue (of any
 * copy) with `code`, and whose value has the `info` shape, its record's every
 * field and type, so a guard never narrows to a record the value isn't. It
 * reads the cause once and never throws: a `cause` getter, getter or Proxy
 * trap that throws makes it `false`.
 *
 * @param params.value Any caught value
 * @param params.code The code its cause issue should have
 * @param params.info The shape of the info record the issue's value holds
 * @returns Whether `value` is a workflow panic of `code`
 */
export function isWorkflowPanic({
	value,
	code,
	info,
}: {
	value: unknown;
	code: WorkflowCode;
	info: InfoShape;
}): boolean {
	if (!(value instanceof Panic)) {
		return false;
	}
	try {
		const cause = readIssue(value.cause);
		if (cause === undefined || codeOf(cause) !== code) {
			return false;
		}
		return matchesShape({ value: issueValue(cause), shape: info });
	} catch {
		// The `cause` getter, or a getter or Proxy trap of the value, threw
		return false;
	}
}

/** Joins a message's lines, leaving out the parts that are absent. */
export function messageLines(lines: readonly (string | undefined)[]): string {
	return lines.filter(isPresent).join("\n");
}

function isPresent(line: string | undefined): line is string {
	return line !== undefined;
}

/** `Please file an issue at <url>`, or nothing without a URL. */
export function issueLine(issueUrl: URL | undefined): string | undefined {
	if (issueUrl === undefined) {
		return undefined;
	}
	return `Please file an issue at ${issueUrl.href}`;
}
