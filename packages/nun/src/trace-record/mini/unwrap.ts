/**
 * Taking what a NunRecord carries, or panicking: `expectOpened`, `expectSent`, `expectDelivery` and their `unwrap…` forms.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type {
	DeliveryRecord,
	NunRecord,
	OpenedRecord,
	SentRecord,
} from "./core.ts";

/**
 * Takes what an `Opened` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Opened`
 * @returns What it carries: a node coming into being, with its id and label
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Opened`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectOpened, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectOpened(Opened({ subject: 1 }), "a opened record"), { subject: 1 });
 * ```
 */
export function expectOpened(self: NunRecord, message: string): OpenedRecord {
	assertIsolated(self, "Opened", message);
	return union(self);
}

/**
 * Takes what an `Opened` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: a node coming into being, with its id and label
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Opened`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapOpened, Opened } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapOpened(Opened({ subject: 1 })), { subject: 1 });
 * ```
 */
export function unwrapOpened(self: NunRecord): OpenedRecord {
	return expectOpened(self, "NunRecord unwrapOpened failed!");
}

/**
 * Takes what a `Sent` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Sent`
 * @returns What it carries: the node that took a signal, and its kind
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Sent`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectSent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectSent(Sent({ node: 1, signal: "Next" }), "a sent record"), { node: 1, signal: "Next" });
 * ```
 */
export function expectSent(self: NunRecord, message: string): SentRecord {
	assertIsolated(self, "Sent", message);
	return union(self);
}

/**
 * Takes what a `Sent` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the node that took a signal, and its kind
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Sent`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapSent, Sent } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapSent(Sent({ node: 1, signal: "Next" })), { node: 1, signal: "Next" });
 * ```
 */
export function unwrapSent(self: NunRecord): SentRecord {
	return expectSent(self, "NunRecord unwrapSent failed!");
}

/**
 * Takes what a `Delivery` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Delivery`
 * @returns What it carries: the node delivering, the kind of signal and the observers it reaches
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Delivery`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectDelivery, Delivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectDelivery(Delivery({ node: 1, signal: "Next", observers: 2 }), "a delivery record"), { node: 1, signal: "Next", observers: 2 });
 * ```
 */
export function expectDelivery(
	self: NunRecord,
	message: string,
): DeliveryRecord {
	assertIsolated(self, "Delivery", message);
	return union(self);
}

/**
 * Takes what a `Delivery` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the node delivering, the kind of signal and the observers it reaches
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Delivery`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapDelivery, Delivery } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapDelivery(Delivery({ node: 1, signal: "Next", observers: 2 })), { node: 1, signal: "Next", observers: 2 });
 * ```
 */
export function unwrapDelivery(self: NunRecord): DeliveryRecord {
	return expectDelivery(self, "NunRecord unwrapDelivery failed!");
}
