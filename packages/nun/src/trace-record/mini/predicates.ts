/**
 * Testing a NunRecord: `isOpened`, `isSent`, `isDelivery`, each with its `…And` form.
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
