/**
 * The panic every workflow helper throws: a {@linkcode Panic} whose cause is
 * an issue with the helper's code, such as `workflow/Todo`, holding what the
 * helper was told as the issue's value. The `…Info` accessors recognize it by
 * that code, so they recognize another copy's panics too, and hand out that
 * value.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import {
	code as codeOf,
	value as issueValue,
} from "@sekhmet/issue/issue/mini/accessors";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/panic/mini/core";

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
 * The info `value` holds if it is a `Panic` (of any copy) whose cause is an
 * issue (of any copy) with `code`, and whose issue value passes `isInfo`, so
 * an accessor never hands out a record the value isn't. It reads the cause
 * once and never throws: a `cause` getter, getter or Proxy trap that throws
 * makes it `None`.
 *
 * @template T The info record the issue's value holds
 * @param params.value Any caught value
 * @param params.code The code its cause issue should have
 * @param params.isInfo Whether the issue's value has the info record's every
 *   field and type; it may throw, as a getter or Proxy trap it reads can
 * @returns `Some` of the issue's value if `value` is a workflow panic of
 *   `code`, otherwise `None`
 */
export function workflowInfo<T>({
	value,
	code,
	isInfo,
}: {
	value: unknown;
	code: WorkflowCode;
	isInfo: (value: unknown) => value is T;
}): Option<T> {
	if (!(value instanceof Panic)) {
		return None();
	}
	try {
		const cause = readIssue(value.cause);
		if (cause === undefined || codeOf(cause) !== code) {
			return None();
		}
		const info = issueValue(cause);
		return isInfo(info) ? Some(info) : None();
	} catch {
		// The `cause` getter, or a getter or Proxy trap of the value, threw
		return None();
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
