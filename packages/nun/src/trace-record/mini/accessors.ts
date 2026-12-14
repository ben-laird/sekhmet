/**
 * Reading what a NunRecord carries: `opened`, `sent`, `delivery`, `linked`, `unlinked`, `finished`, each as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	DeliveryRecord,
	FinishedRecord,
	LinkRecord,
	NunRecord,
	OpenedRecord,
	SentRecord,
} from "./core.ts";

/**
 * Reads what an `Opened` record carries: a node coming into being, with its id and label.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Opened`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { opened, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(opened(Opened({ subject: 1 }))), true);
 * ```
 */
export function opened(self: NunRecord): Option<OpenedRecord> {
	return match(self)({
		Opened: (opened) => Some(opened),
		Sent: () => None<OpenedRecord>(),
		Delivery: () => None<OpenedRecord>(),
		Linked: () => None<OpenedRecord>(),
		Unlinked: () => None<OpenedRecord>(),
		Finished: () => None<OpenedRecord>(),
	});
}

/**
 * Reads what a `Sent` record carries: the node that took a signal, and its kind.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Sent`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { sent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(sent(Sent({ node: 1, signal: "Next" }))), true);
 * ```
 */
export function sent(self: NunRecord): Option<SentRecord> {
	return match(self)({
		Opened: () => None<SentRecord>(),
		Sent: (sent) => Some(sent),
		Delivery: () => None<SentRecord>(),
		Linked: () => None<SentRecord>(),
		Unlinked: () => None<SentRecord>(),
		Finished: () => None<SentRecord>(),
	});
}

/**
 * Reads what a `Delivery` record carries: the node delivering, the kind of signal and the observers it reaches.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Delivery`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { delivery, Delivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(delivery(Delivery({ node: 1, signal: "Next", observers: 2 }))), true);
 * ```
 */
export function delivery(self: NunRecord): Option<DeliveryRecord> {
	return match(self)({
		Opened: () => None<DeliveryRecord>(),
		Sent: () => None<DeliveryRecord>(),
		Delivery: (delivery) => Some(delivery),
		Linked: () => None<DeliveryRecord>(),
		Unlinked: () => None<DeliveryRecord>(),
		Finished: () => None<DeliveryRecord>(),
	});
}

/**
 * Reads what a `Linked` record carries: the node read, and the node reading it.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Linked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { linked, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(linked(Linked({ from: 1, to: 2 }))), true);
 * ```
 */
export function linked(self: NunRecord): Option<LinkRecord> {
	return match(self)({
		Opened: () => None<LinkRecord>(),
		Sent: () => None<LinkRecord>(),
		Delivery: () => None<LinkRecord>(),
		Linked: (linked) => Some(linked),
		Unlinked: () => None<LinkRecord>(),
		Finished: () => None<LinkRecord>(),
	});
}

/**
 * Reads what an `Unlinked` record carries: the node no longer read, and the node that read it.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Unlinked`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { unlinked, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(unlinked(Unlinked({ from: 1, to: 2 }))), true);
 * ```
 */
export function unlinked(self: NunRecord): Option<LinkRecord> {
	return match(self)({
		Opened: () => None<LinkRecord>(),
		Sent: () => None<LinkRecord>(),
		Delivery: () => None<LinkRecord>(),
		Linked: () => None<LinkRecord>(),
		Unlinked: (unlinked) => Some(unlinked),
		Finished: () => None<LinkRecord>(),
	});
}

/**
 * Reads what a `Finished` record carries: the node that ended with nothing left attached.
 *
 * @param self The record to read
 * @returns `Some` of what it carries for `Finished`, otherwise `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isSome } from "@sekhmet/enum/option/mini";
 * import { finished, Finished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(isSome(finished(Finished({ node: 1 }))), true);
 * ```
 */
export function finished(self: NunRecord): Option<FinishedRecord> {
	return match(self)({
		Opened: () => None<FinishedRecord>(),
		Sent: () => None<FinishedRecord>(),
		Delivery: () => None<FinishedRecord>(),
		Linked: () => None<FinishedRecord>(),
		Unlinked: () => None<FinishedRecord>(),
		Finished: (finished) => Some(finished),
	});
}
