/**
 * The `NunRecord` class, its constructors, and the plain records each
 * variant carries: what a nun node tells a `Tracer` it did.
 *
 * @module
 */

import { Enum, match, type Split } from "@sekhmet/enum/core/mini";
import type { SubjectId } from "@/src/trace/trace.ts";

/**
 * Which signal a send or a delivery carried: a value (`"Next"`) or the
 * stream's end (`"Ended"`). A trace carries no values unless asked, so a
 * record names the kind alone.
 */
export type SignalKind = "Next" | "Ended";

/**
 * What an `Opened` record carries: a node coming into being, with the id
 * the tracer gave it and its label, if it has one.
 *
 * @example
 * ```ts
 * import type { OpenedRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * const opened: OpenedRecord = { subject: 1, label: "numbers" };
 * ```
 */
export interface OpenedRecord {
	/** The id the tracer gave the node, which later records name it by. */
	readonly subject: SubjectId;
	/** What the node is called in the event graph, if it was given a name. */
	readonly label?: string;
}

/**
 * What a `Sent` record carries: a signal a node took, to deliver now or
 * once the delivery in progress ends.
 *
 * @example
 * ```ts
 * import type { SentRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * const sent: SentRecord = { node: 1, signal: "Next" };
 * ```
 */
export interface SentRecord {
	/** The node that took the signal. */
	readonly node: SubjectId;
	/** The kind of signal it took. */
	readonly signal: SignalKind;
}

/**
 * What a `Delivery` record carries: a node handing one signal to each of
 * its observers.
 *
 * @example
 * ```ts
 * import type { DeliveryRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * const delivery: DeliveryRecord = { node: 1, signal: "Next", observers: 2 };
 * ```
 */
export interface DeliveryRecord {
	/** The node delivering. */
	readonly node: SubjectId;
	/** The kind of signal it delivers. */
	readonly signal: SignalKind;
	/** How many observers were attached as the delivery began. */
	readonly observers: number;
}

/**
 * What a `Linked` or `Unlinked` record carries: a link in the event graph,
 * from the node read to the node reading it (an operator's output).
 *
 * @example
 * ```ts
 * import type { LinkRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * const link: LinkRecord = { from: 1, to: 2 };
 * ```
 */
export interface LinkRecord {
	/** The node read: the source. */
	readonly from: SubjectId;
	/** The node reading it: the operator's output. */
	readonly to: SubjectId;
}

/**
 * What a `Finished` record carries: a node that ended, and released its
 * last observer, so nothing can attach any more.
 *
 * @example
 * ```ts
 * import type { FinishedRecord } from "@sekhmet/nun/trace-record/mini";
 *
 * const finished: FinishedRecord = { node: 1 };
 * ```
 */
export interface FinishedRecord {
	/** The node that finished. */
	readonly node: SubjectId;
}

/**
 * The variant types for a NunRecord:
 * - `Opened`: a node came into being, and the tracer gave it an id;
 * - `Sent`: a node took a signal (a span: its delivery nests in it when it
 *   is delivered at once);
 * - `Delivery`: a node handed a signal to its observers (a span, caused
 *   by the `Sent` that queued it);
 * - `Linked`: an operator's observer attached to a node, so the operator's
 *   output reads it;
 * - `Unlinked`: that observer detached;
 * - `Finished`: a node ended and released its last observer.
 */
type Variants = Split<{
	Opened: [opened: OpenedRecord];
	Sent: [sent: SentRecord];
	Delivery: [delivery: DeliveryRecord];
	Linked: [linked: LinkRecord];
	Unlinked: [unlinked: LinkRecord];
	Finished: [finished: FinishedRecord];
}>;

export type { Variants as NunRecordVariants };

/**
 * A `NunRecord` as plain data: its kind beside the fields its variant
 * carries, what `JSON.stringify` writes for it.
 */
export type NunRecordJson =
	| ({ readonly kind: "Opened" } & OpenedRecord)
	| ({ readonly kind: "Sent" } & SentRecord)
	| ({ readonly kind: "Delivery" } & DeliveryRecord)
	| ({ readonly kind: "Linked" } & LinkRecord)
	| ({ readonly kind: "Unlinked" } & LinkRecord)
	| ({ readonly kind: "Finished" } & FinishedRecord);
// {}

/**
 * What a nun node tells a `Tracer` it did: the records of nun's trace
 * protocol. Each carries plain data and subject ids, never a node, a
 * view or an observer, so a trace built from them grants nothing.
 *
 * It serializes through `toJSON` as its kind beside its fields, so a
 * trace survives `JSON.stringify` and a round trip.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(
 * 	JSON.stringify(Sent({ node: 1, signal: "Next" })),
 * 	'{"kind":"Sent","node":1,"signal":"Next"}',
 * );
 * ```
 */
export class NunRecord extends Enum<Variants> {
	/**
	 * The record as plain data: its kind beside its fields.
	 *
	 * @returns What `JSON.stringify` writes for it
	 */
	toJSON(): NunRecordJson {
		return match(this)({
			Opened: (opened): NunRecordJson => ({ kind: "Opened", ...opened }),
			Sent: (sent): NunRecordJson => ({ kind: "Sent", ...sent }),
			Delivery: (delivery): NunRecordJson => {
				return { kind: "Delivery", ...delivery };
			},
			Linked: (linked): NunRecordJson => ({ kind: "Linked", ...linked }),
			Unlinked: (unlinked): NunRecordJson => {
				return { kind: "Unlinked", ...unlinked };
			},
			Finished: (finished): NunRecordJson => {
				return { kind: "Finished", ...finished };
			},
		});
	}
}

/**
 * Constructs the record of a node coming into being (the `Opened`
 * variant).
 *
 * @param opened The node's id and label
 * @returns An `Opened` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpened, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isOpened(Opened({ subject: 1 })), true);
 * ```
 */
export function Opened(opened: OpenedRecord): NunRecord {
	return new NunRecord("Opened", opened);
}

/**
 * Constructs the record of a node taking a signal (the `Sent` variant).
 *
 * @param sent The node and the kind of signal
 * @returns A `Sent` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSent(Sent({ node: 1, signal: "Ended" })), true);
 * ```
 */
export function Sent(sent: SentRecord): NunRecord {
	return new NunRecord("Sent", sent);
}

/**
 * Constructs the record of a node delivering a signal (the `Delivery`
 * variant).
 *
 * @param delivery The node, the kind of signal and the observers it reaches
 * @returns A `Delivery` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Delivery, isDelivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isDelivery(Delivery({ node: 1, signal: "Next", observers: 0 })), true);
 * ```
 */
export function Delivery(delivery: DeliveryRecord): NunRecord {
	return new NunRecord("Delivery", delivery);
}

/**
 * Constructs the record of an operator's observer attaching to a node (the
 * `Linked` variant).
 *
 * @param linked The node read, and the node reading it
 * @returns A `Linked` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLinked, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isLinked(Linked({ from: 1, to: 2 })), true);
 * ```
 */
export function Linked(linked: LinkRecord): NunRecord {
	return new NunRecord("Linked", linked);
}

/**
 * Constructs the record of an operator's observer detaching from a node
 * (the `Unlinked` variant).
 *
 * @param unlinked The node no longer read, and the node that read it
 * @returns An `Unlinked` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUnlinked, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isUnlinked(Unlinked({ from: 1, to: 2 })), true);
 * ```
 */
export function Unlinked(unlinked: LinkRecord): NunRecord {
	return new NunRecord("Unlinked", unlinked);
}

/**
 * Constructs the record of a node finishing: it ended and released its
 * last observer (the `Finished` variant).
 *
 * @param finished The node
 * @returns A `Finished` record
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Finished, isFinished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isFinished(Finished({ node: 1 })), true);
 * ```
 */
export function Finished(finished: FinishedRecord): NunRecord {
	return new NunRecord("Finished", finished);
}
