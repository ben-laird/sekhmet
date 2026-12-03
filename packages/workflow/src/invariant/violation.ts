/**
 * The panic every invariant check throws: one header, the expected behavior,
 * a line per offending value of the check that failed, and the issue URL.
 *
 * @module
 */

import { describeValue, UNRENDERABLE } from "../workflow-panic/describe.ts";
import { guardedMessage, textField, urlField } from "../workflow-panic/read.ts";
import {
	issueLine,
	messageLines,
	raiseWorkflowPanic,
} from "../workflow-panic/workflow-panic.ts";
import type { InvariantCause, InvariantCheck } from "./invariant.ts";

/**
 * Panics as `Panic (workflow/Invariant)` for the failed `check`, reading the
 * expected behavior and issue URL off the caller's `options` without
 * throwing. The cause is an issue with the code `workflow/Invariant` holding
 * an {@linkcode InvariantCause}.
 *
 * @param params.check Which check failed, with its offending value(s)
 * @param params.options The caller's options, typed or not
 * @returns Never; it always panics
 */
export function violated({
	check,
	options,
}: {
	check: InvariantCheck;
	options: unknown;
}): never {
	const expectedBehavior =
		textField({ from: options, key: "expectedBehavior" }) ?? NOT_GIVEN;
	const issueUrl = urlField({ from: options, key: "issueUrl" });
	return raiseWorkflowPanic<InvariantCause>({
		code: "workflow/Invariant",
		header: HEADER,
		message: guardedMessage({
			header: HEADER,
			build: () => {
				return messageLines([
					HEADER,
					`Expected behavior: ${expectedBehavior}`,
					...checkLines(check),
					issueLine(issueUrl),
				]);
			},
		}),
		value: { check, expectedBehavior, issueUrl },
	});
}

/** The lines a failed check adds to the message, after the expected behavior. */
function checkLines(check: InvariantCheck): readonly string[] {
	switch (check.kind) {
		case "condition": {
			return [];
		}
		case "defined": {
			return [`Absent value: ${describeValue(check.value)}`];
		}
		case "satisfies": {
			return [`Rejected value: ${describeValue(check.value)}`];
		}
		case "equal": {
			return [
				`Actual value: ${shownField({ from: check, key: "actual" })}`,
				`Expected value: ${shownField({ from: check, key: "expected" })}`,
			];
		}
	}
}

/** A field of a check, rendered; the unrenderable marker when it is left out. */
function shownField({ from, key }: { from: object; key: string }): string {
	if (!(key in from)) {
		return UNRENDERABLE;
	}
	return describeValue(Reflect.get(from, key));
}

const HEADER = "an invariant was violated";

/** The expected behavior shown when an untyped caller gave none. */
const NOT_GIVEN = "(not given)";
