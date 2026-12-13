/**
 * Testing a NunRecord: `isOpened`, `isSent`, `isDelivery`, `isLinked`, `isUnlinked`, `isFinished`, each with its `…And` form.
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
	DeliveryRecord,
	FinishedRecord,
	LinkRecord,
	NunRecord,
	NunRecordVariants,
	OpenedRecord,
	SentRecord,
} from "./core.ts";

/**
 * Checks whether the record is `Opened`: a node coming into being, with its id and label.
 *
 * @param self The record to check
 * @returns Whether it is `Opened`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpened, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isOpened(Opened({ subject: 1 })), true);
 * ```
 */
export function isOpened(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Opened">> & NunRecord {
	return isolate(self, "Opened");
}

/**
 * Checks whether the record is `Opened` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Opened` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isOpenedAnd, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isOpenedAnd(Opened({ subject: 1 }), () => false), false);
 * ```
 */
export function isOpenedAnd(
	self: NunRecord,
	predicate: (opened: OpenedRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Opened">> & NunRecord {
	return isolateAnd(self, "Opened", predicate);
}

/**
 * Checks whether the record is `Sent`: the node that took a signal, and its kind.
 *
 * @param self The record to check
 * @returns Whether it is `Sent`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSent(Sent({ node: 1, signal: "Next" })), true);
 * ```
 */
export function isSent(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Sent">> & NunRecord {
	return isolate(self, "Sent");
}

/**
 * Checks whether the record is `Sent` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Sent` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSentAnd, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSentAnd(Sent({ node: 1, signal: "Next" }), () => false), false);
 * ```
 */
export function isSentAnd(
	self: NunRecord,
	predicate: (sent: SentRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Sent">> & NunRecord {
	return isolateAnd(self, "Sent", predicate);
}

/**
 * Checks whether the record is `Delivery`: the node delivering, the kind of signal and the observers it reaches.
 *
 * @param self The record to check
 * @returns Whether it is `Delivery`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isDelivery, Delivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isDelivery(Delivery({ node: 1, signal: "Next", observers: 2 })), true);
 * ```
 */
export function isDelivery(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Delivery">> & NunRecord {
	return isolate(self, "Delivery");
}

/**
 * Checks whether the record is `Delivery` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Delivery` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isDeliveryAnd, Delivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isDeliveryAnd(Delivery({ node: 1, signal: "Next", observers: 2 }), () => false), false);
 * ```
 */
export function isDeliveryAnd(
	self: NunRecord,
	predicate: (delivery: DeliveryRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Delivery">> & NunRecord {
	return isolateAnd(self, "Delivery", predicate);
}

/**
 * Checks whether the record is `Linked`: the node read, and the node reading it.
 *
 * @param self The record to check
 * @returns Whether it is `Linked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLinked, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isLinked(Linked({ from: 1, to: 2 })), true);
 * ```
 */
export function isLinked(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Linked">> & NunRecord {
	return isolate(self, "Linked");
}

/**
 * Checks whether the record is `Linked` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Linked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isLinkedAnd, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isLinkedAnd(Linked({ from: 1, to: 2 }), () => false), false);
 * ```
 */
export function isLinkedAnd(
	self: NunRecord,
	predicate: (linked: LinkRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Linked">> & NunRecord {
	return isolateAnd(self, "Linked", predicate);
}

/**
 * Checks whether the record is `Unlinked`: the node no longer read, and the node that read it.
 *
 * @param self The record to check
 * @returns Whether it is `Unlinked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUnlinked, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isUnlinked(Unlinked({ from: 1, to: 2 })), true);
 * ```
 */
export function isUnlinked(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Unlinked">> & NunRecord {
	return isolate(self, "Unlinked");
}

/**
 * Checks whether the record is `Unlinked` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Unlinked` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUnlinkedAnd, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isUnlinkedAnd(Unlinked({ from: 1, to: 2 }), () => false), false);
 * ```
 */
export function isUnlinkedAnd(
	self: NunRecord,
	predicate: (unlinked: LinkRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Unlinked">> & NunRecord {
	return isolateAnd(self, "Unlinked", predicate);
}

/**
 * Checks whether the record is `Finished`: the node that ended with nothing left attached.
 *
 * @param self The record to check
 * @returns Whether it is `Finished`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isFinished, Finished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isFinished(Finished({ node: 1 })), true);
 * ```
 */
export function isFinished(
	self: NunRecord,
): self is Enum<Isolate<NunRecordVariants, "Finished">> & NunRecord {
	return isolate(self, "Finished");
}

/**
 * Checks whether the record is `Finished` and what it carries satisfies a
 * predicate.
 *
 * @param self The record to check
 * @param predicate Tests what it carries
 * @returns Whether it is `Finished` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isFinishedAnd, Finished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isFinishedAnd(Finished({ node: 1 }), () => false), false);
 * ```
 */
export function isFinishedAnd(
	self: NunRecord,
	predicate: (finished: FinishedRecord) => boolean,
): self is Enum<Isolate<NunRecordVariants, "Finished">> & NunRecord {
	return isolateAnd(self, "Finished", predicate);
}
