/**
 * Taking what a NunRecord carries, or panicking: `expectOpened`, `expectSent`, `expectDelivery`, `expectLinked`, `expectUnlinked`, `expectFinished` and their `unwrap…` forms.
 *
 * @module
 */

import { assertIsolated, union } from "@sekhmet/enum/core/mini";
import type {
	DeliveryRecord,
	FinishedRecord,
	LinkRecord,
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

/**
 * Takes what a `Linked` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Linked`
 * @returns What it carries: the node read, and the node reading it
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Linked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectLinked, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectLinked(Linked({ from: 1, to: 2 }), "a linked record"), { from: 1, to: 2 });
 * ```
 */
export function expectLinked(self: NunRecord, message: string): LinkRecord {
	assertIsolated(self, "Linked", message);
	return union(self);
}

/**
 * Takes what a `Linked` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the node read, and the node reading it
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Linked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapLinked, Linked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapLinked(Linked({ from: 1, to: 2 })), { from: 1, to: 2 });
 * ```
 */
export function unwrapLinked(self: NunRecord): LinkRecord {
	return expectLinked(self, "NunRecord unwrapLinked failed!");
}

/**
 * Takes what an `Unlinked` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Unlinked`
 * @returns What it carries: the node no longer read, and the node that read it
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Unlinked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectUnlinked, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectUnlinked(Unlinked({ from: 1, to: 2 }), "a unlinked record"), { from: 1, to: 2 });
 * ```
 */
export function expectUnlinked(self: NunRecord, message: string): LinkRecord {
	assertIsolated(self, "Unlinked", message);
	return union(self);
}

/**
 * Takes what an `Unlinked` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the node no longer read, and the node that read it
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Unlinked`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapUnlinked, Unlinked } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapUnlinked(Unlinked({ from: 1, to: 2 })), { from: 1, to: 2 });
 * ```
 */
export function unwrapUnlinked(self: NunRecord): LinkRecord {
	return expectUnlinked(self, "NunRecord unwrapUnlinked failed!");
}

/**
 * Takes what a `Finished` record carries, or panics with `message`.
 *
 * @param self The record
 * @param message The panic's message when it is not `Finished`
 * @returns What it carries: the node that ended with nothing left attached
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Finished`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { expectFinished, Finished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(expectFinished(Finished({ node: 1 }), "a finished record"), { node: 1 });
 * ```
 */
export function expectFinished(
	self: NunRecord,
	message: string,
): FinishedRecord {
	assertIsolated(self, "Finished", message);
	return union(self);
}

/**
 * Takes what a `Finished` record carries, or panics.
 *
 * @param self The record
 * @returns What it carries: the node that ended with nothing left attached
 * @throws {Panic} `enum/UnexpectedVariant` when it is not `Finished`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { unwrapFinished, Finished } from "@sekhmet/nun/trace-record/mini";
 *
 * assertEquals(unwrapFinished(Finished({ node: 1 })), { node: 1 });
 * ```
 */
export function unwrapFinished(self: NunRecord): FinishedRecord {
	return expectFinished(self, "NunRecord unwrapFinished failed!");
}
