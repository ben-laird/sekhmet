/**
 * Reading what a NunRecord carries: `opened`, `sent`, `delivery`, each as an `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	DeliveryRecord,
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
	});
}
