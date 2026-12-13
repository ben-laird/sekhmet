/**
 * `NunRecord`: its constructors, predicates, accessors and unwraps, and
 * its `toJSON`, which writes a record as its kind beside its fields.
 */

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import { delivery, opened, sent } from "./accessors.ts";
import {
	Delivery,
	type DeliveryRecord,
	NunRecord,
	Opened,
	type OpenedRecord,
	Sent,
	type SentRecord,
} from "./core.ts";
import {
	isDelivery,
	isDeliveryAnd,
	isOpened,
	isOpenedAnd,
	isSent,
	isSentAnd,
} from "./predicates.ts";
import {
	expectDelivery,
	expectSent,
	unwrapDelivery,
	unwrapOpened,
	unwrapSent,
} from "./unwrap.ts";

/** A labeled node, opened as the tracer's first subject. */
const OPENED: OpenedRecord = { subject: 1, label: "numbers" };

/** A value the node took. */
const SENT: SentRecord = { node: 1, signal: "Next" };

/** The node delivering its end to two observers. */
const DELIVERY: DeliveryRecord = { node: 1, signal: "Ended", observers: 2 };

Deno.test("each constructor builds its variant of NunRecord", () => {
	// Given: one record of each kind
	const records = [Opened(OPENED), Sent(SENT), Delivery(DELIVERY)];

	// When: their kinds are read
	const kinds = records.map((record) => unionKinds(record));

	// Then: each is a NunRecord and an Enum, of its own kind
	for (const record of records) {
		assertInstanceOf(
			record,
			NunRecord,
			"each constructor should build a NunRecord",
		);

		assertInstanceOf(record, Enum, "each NunRecord should be an Enum");
	}

	assertEquals(
		kinds,
		["Opened", "Sent", "Delivery"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates tell the variants apart, and test what each carries", () => {
	// Given: one record of each kind
	const records = [Opened(OPENED), Sent(SENT), Delivery(DELIVERY)];

	// When: each predicate tests each record
	const tested = records.map((record) => [
		isOpened(record),
		isSent(record),
		isDelivery(record),
	]);

	// Then: each holds only for its variant, and the And forms test the payload
	assertEquals(
		tested,
		[
			[true, false, false],
			[false, true, false],
			[false, false, true],
		],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		[
			isOpenedAnd(Opened(OPENED), ({ label }) => label === OPENED.label),
			isSentAnd(Sent(SENT), ({ signal }) => signal === "Ended"),
			isDeliveryAnd(Delivery(DELIVERY), ({ observers }) => observers > 1),
		],
		[true, false, true],
		"each And form should test what its variant carries",
	);
});

Deno.test("the accessors read their own variant, and the unwraps take it or panic", () => {
	// Given: one record of each kind
	const records = [Opened(OPENED), Sent(SENT), Delivery(DELIVERY)];

	// When: each is read by its own accessor and unwrapped
	const read = [
		opened(Opened(OPENED)),
		sent(Sent(SENT)),
		delivery(Delivery(DELIVERY)),
	];
	const taken = [
		unwrapOpened(Opened(OPENED)),
		unwrapSent(Sent(SENT)),
		unwrapDelivery(Delivery(DELIVERY)),
	];

	// Then: each gives its payload, the others nothing, and the wrong variant panics
	assertEquals(
		read,
		[Some(OPENED), Some(SENT), Some(DELIVERY)],
		"each accessor should read its own variant's payload",
	);

	assertEquals(taken, [OPENED, SENT, DELIVERY], "each unwrap should take it");

	assertEquals(
		records.slice(1).every((record) => isNone(opened(record))),
		true,
		"an accessor should read nothing from another variant",
	);

	assertThrows(
		() => expectSent(Opened(OPENED), "a send"),
		Panic,
		"a send",
		"expectSent should panic with its message on another variant",
	);

	assertThrows(
		() => expectDelivery(Sent(SENT), "a delivery"),
		Panic,
		"a delivery",
		"expectDelivery should panic with its message on another variant",
	);
});

Deno.test("toJSON writes a record as its kind beside its fields, and survives a round trip", () => {
	// Given: one record of each kind, one with no label
	const records = [Opened({ subject: 2 }), Sent(SENT), Delivery(DELIVERY)];

	// When: they go through JSON
	const json: unknown = JSON.parse(JSON.stringify(records));

	// Then: each is its kind beside its fields, an absent label left out
	assertEquals(
		json,
		[
			{ kind: "Opened", subject: 2 },
			{ kind: "Sent", ...SENT },
			{ kind: "Delivery", ...DELIVERY },
		],
		"each record should serialize as its kind and fields",
	);
});
