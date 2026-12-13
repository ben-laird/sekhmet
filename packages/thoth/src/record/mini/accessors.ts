/**
 * Reading what a ThothRecord carries: `mark`, `end`, each as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { EndRecord, MarkRecord, ThothRecord } from "./core.ts";

/**
 * Reads what a `Mark` record carries: a label put in the trace.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Mark`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { mark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isSome(mark(Mark({ label: "act" }))), true);
 * ```
 */
export function mark(self: ThothRecord): Option<MarkRecord> {
	return match(self)({
		Mark: (mark) => Some(mark),
		End: () => None<MarkRecord>(),
	});
}

/**
 * Reads what an `End` record carries: the span it closes, and whether its work threw.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `End`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { end, End } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isSome(end(End({ of: 1, aborted: false }))), true);
 * ```
 */
export function end(self: ThothRecord): Option<EndRecord> {
	return match(self)({
		Mark: () => None<EndRecord>(),
		End: (end) => Some(end),
	});
}
