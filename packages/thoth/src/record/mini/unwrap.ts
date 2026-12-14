/**
 * Taking what a ThothRecord carries, or panicking: `expectMark`, `expectEnd` and their `unwrap…` forms.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type { EndRecord, MarkRecord, ThothRecord } from "./core.ts";

/**
 * Takes what a `Mark` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Mark`
 * @returns What it carries: a label put in the trace
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Mark`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectMark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(expectMark(Mark({ label: "act" }), "a mark record"), { label: "act" });
 * ```
 */
export function expectMark(self: ThothRecord, message: string): MarkRecord {
	assertIsolated(self, "Mark", message);
	return union(self);
}

/**
 * Takes what a `Mark` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: a label put in the trace
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Mark`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapMark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(unwrapMark(Mark({ label: "act" })), { label: "act" });
 * ```
 */
export function unwrapMark(self: ThothRecord): MarkRecord {
	return expectMark(self, "ThothRecord unwrapMark failed!");
}

/**
 * Takes what an `End` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `End`
 * @returns What it carries: the span it closes, and whether its work threw
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `End`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectEnd, End } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(expectEnd(End({ of: 1, aborted: false }), "a end record"), { of: 1, aborted: false });
 * ```
 */
export function expectEnd(self: ThothRecord, message: string): EndRecord {
	assertIsolated(self, "End", message);
	return union(self);
}

/**
 * Takes what an `End` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the span it closes, and whether its work threw
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `End`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapEnd, End } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(unwrapEnd(End({ of: 1, aborted: false })), { of: 1, aborted: false });
 * ```
 */
export function unwrapEnd(self: ThothRecord): EndRecord {
	return expectEnd(self, "ThothRecord unwrapEnd failed!");
}
