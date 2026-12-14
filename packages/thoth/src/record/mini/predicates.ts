/**
 * Testing a ThothRecord: `isMark`, `isEnd`, each with its `…And` form.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	EndRecord,
	MarkRecord,
	ThothRecord,
	ThothRecordVariants,
} from "./core.ts";

/**
 * Checks whether the record is `Mark`: a label put in the trace.
 *
 * @param self The record to check
 * @returns Whether it is `Mark`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isMark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isMark(Mark({ label: "act" })), true);
 * ```
 */
export function isMark(
	self: ThothRecord,
): self is Enum<Isolate<ThothRecordVariants, "Mark">> & ThothRecord {
	return isolate(self, "Mark");
}

/**
 * Checks whether the record is `Mark` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Mark` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isMarkAnd, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isMarkAnd(Mark({ label: "act" }), () => false), false);
 * ```
 */
export function isMarkAnd(
	self: ThothRecord,
	predicate: (mark: MarkRecord) => boolean,
): self is Enum<Isolate<ThothRecordVariants, "Mark">> & ThothRecord {
	return isolateAnd(self, "Mark", predicate);
}

/**
 * Checks whether the record is `End`: the span it closes, and whether its work threw.
 *
 * @param self The record to check
 * @returns Whether it is `End`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isEnd, End } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isEnd(End({ of: 1, aborted: false })), true);
 * ```
 */
export function isEnd(
	self: ThothRecord,
): self is Enum<Isolate<ThothRecordVariants, "End">> & ThothRecord {
	return isolate(self, "End");
}

/**
 * Checks whether the record is `End` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `End` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isEndAnd, End } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isEndAnd(End({ of: 1, aborted: false }), () => false), false);
 * ```
 */
export function isEndAnd(
	self: ThothRecord,
	predicate: (end: EndRecord) => boolean,
): self is Enum<Isolate<ThothRecordVariants, "End">> & ThothRecord {
	return isolateAnd(self, "End", predicate);
}
