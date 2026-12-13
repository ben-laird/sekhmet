/**
 * The `ThothRecord` class, its constructors, and the plain records each
 * variant carries: what the recorder itself writes into a trace.
 *
 * @module
 */

import { Enum, match, type Split } from "@sekhmet/enum/core/mini";
import type { EventId } from "@sekhmet/nun/trace";

/**
 * What a `Mark` record carries: a label you put in the trace with
 * `trace.mark(label)`, to slice it on.
 *
 * @example
 * ```ts
 * import type { MarkRecord } from "@sekhmet/thoth/record/mini";
 *
 * const mark: MarkRecord = { label: "act" };
 * ```
 */
export interface MarkRecord {
	/** What the mark is called. */
	readonly label: string;
}

/**
 * What an `End` record carries: the span it closes, and whether its work
 * threw.
 *
 * @example
 * ```ts
 * import type { EndRecord } from "@sekhmet/thoth/record/mini";
 *
 * const end: EndRecord = { of: 3, aborted: false };
 * ```
 */
export interface EndRecord {
	/** The id of the span's begin. */
	readonly of: EventId;
	/** Whether the span's work threw, so the span closed early. */
	readonly aborted: boolean;
}

/**
 * The variant types for a ThothRecord:
 * - `Mark`: a label you put in the trace;
 * - `End`: a span closing.
 */
type Variants = Split<{
	Mark: [mark: MarkRecord];
	End: [end: EndRecord];
}>;

export type { Variants as ThothRecordVariants };

/**
 * A `ThothRecord` as plain data: its kind beside the fields its variant
 * carries, what `JSON.stringify` writes for it.
 */
export type ThothRecordJson =
	| ({ readonly kind: "Mark" } & MarkRecord)
	| ({ readonly kind: "End" } & EndRecord);
// {}

/**
 * What the recorder writes into a trace itself, beside the records of the
 * packages it traces: a `Mark` you put there, and the `End` of each span.
 * It serializes through `toJSON` as its kind beside its fields.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(JSON.stringify(Mark({ label: "act" })), '{"kind":"Mark","label":"act"}');
 * ```
 */
export class ThothRecord extends Enum<Variants> {
	/**
	 * The record as plain data: its kind beside its fields.
	 *
	 * @returns What `JSON.stringify` writes for it
	 */
	toJSON(): ThothRecordJson {
		return match(this)({
			Mark: (mark): ThothRecordJson => ({ kind: "Mark", ...mark }),
			End: (end): ThothRecordJson => ({ kind: "End", ...end }),
		});
	}
}

/**
 * Constructs the record of a label put in the trace (the `Mark` variant).
 *
 * @param mark The label
 * @returns A `Mark` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isMark, Mark } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isMark(Mark({ label: "act" })), true);
 * ```
 */
export function Mark(mark: MarkRecord): ThothRecord {
	return new ThothRecord("Mark", mark);
}

/**
 * Constructs the record of a span closing (the `End` variant).
 *
 * @param end The span it closes, and whether its work threw
 * @returns An `End` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { End, isEnd } from "@sekhmet/thoth/record/mini";
 *
 * assertEquals(isEnd(End({ of: 1, aborted: false })), true);
 * ```
 */
export function End(end: EndRecord): ThothRecord {
	return new ThothRecord("End", end);
}
