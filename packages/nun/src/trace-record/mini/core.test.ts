/**
 * `NunRecord`: its constructors, predicates, accessors and unwraps, and
 * its `toJSON`, which writes a record as its kind beside its fields.
 */

import { Enum, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, Some } from "@sekhmet/enum/option/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import {
	delivery,
	finished,
	linked,
	opened,
	sent,
	unlinked,
} from "./accessors.ts";
import {
	Delivery,
	type DeliveryRecord,
	Finished,
	type FinishedRecord,
	Linked,
	type LinkRecord,
	NunRecord,
	Opened,
	type OpenedRecord,
	Sent,
	type SentRecord,
	Unlinked,
} from "./core.ts";
import {
	isDelivery,
	isDeliveryAnd,
	isFinished,
	isFinishedAnd,
	isLinked,
	isLinkedAnd,
	isOpened,
	isOpenedAnd,
	isSent,
	isSentAnd,
	isUnlinked,
	isUnlinkedAnd,
} from "./predicates.ts";
import {
	expectDelivery,
	expectFinished,
	expectSent,
	unwrapDelivery,
	unwrapFinished,
	unwrapLinked,
	unwrapOpened,
	unwrapSent,
	unwrapUnlinked,
} from "./unwrap.ts";

/** A labeled node, opened as the tracer's first subject. */
const OPENED: OpenedRecord = { subject: 1, label: "numbers" };

/** A value the node took. */
const SENT: SentRecord = { node: 1, signal: "Next" };

/** The node delivering its end to two observers. */
const DELIVERY: DeliveryRecord = { node: 1, signal: "Ended", observers: 2 };

/** The node read by a second one, which reads it. */
const LINK: LinkRecord = { from: 1, to: 2 };

/** The node, ended with nothing left attached. */
const FINISHED: FinishedRecord = { node: 1 };

/** One record of each kind, in declaration order. */
const RECORDS: readonly NunRecord[] = [
	Opened(OPENED),
	Sent(SENT),
	Delivery(DELIVERY),
	Linked(LINK),
	Unlinked(LINK),
	Finished(FINISHED),
];

Deno.test("each constructor builds its variant of NunRecord", () => {
	// Given: one record of each kind
	const records = RECORDS;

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
		["Opened", "Sent", "Delivery", "Linked", "Unlinked", "Finished"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates tell the variants apart, and test what each carries", () => {
	// Given: one record of each kind
	const records = RECORDS;

	// When: each predicate tests each record
	const tested = records.map((record) => [
		isOpened(record),
		isSent(record),
		isDelivery(record),
		isLinked(record),
		isUnlinked(record),
		isFinished(record),
	]);

	// Then: each holds only for its variant, and the And forms test the payload
	assertEquals(
		tested,
		[
			[true, false, false, false, false, false],
			[false, true, false, false, false, false],
			[false, false, true, false, false, false],
			[false, false, false, true, false, false],
			[false, false, false, false, true, false],
			[false, false, false, false, false, true],
		],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		[
			isOpenedAnd(Opened(OPENED), ({ label }) => label === OPENED.label),
			isSentAnd(Sent(SENT), ({ signal }) => signal === "Ended"),
			isDeliveryAnd(Delivery(DELIVERY), ({ observers }) => observers > 1),
			isLinkedAnd(Linked(LINK), ({ to }) => to === LINK.to),
			isUnlinkedAnd(Unlinked(LINK), ({ from }) => from === LINK.to),
			isFinishedAnd(Finished(FINISHED), ({ node }) => node === FINISHED.node),
		],
		[true, false, true, true, false, true],
		"each And form should test what its variant carries",
	);
});

Deno.test("the accessors read their own variant, and the unwraps take it or panic", () => {
	// Given: one record of each kind
	const records = RECORDS;

	// When: each is read by its own accessor and unwrapped
	const read = [
		opened(Opened(OPENED)),
		sent(Sent(SENT)),
		delivery(Delivery(DELIVERY)),
		linked(Linked(LINK)),
		unlinked(Unlinked(LINK)),
		finished(Finished(FINISHED)),
	];
	const taken = [
		unwrapOpened(Opened(OPENED)),
		unwrapSent(Sent(SENT)),
		unwrapDelivery(Delivery(DELIVERY)),
		unwrapLinked(Linked(LINK)),
		unwrapUnlinked(Unlinked(LINK)),
		unwrapFinished(Finished(FINISHED)),
	];

	// Then: each gives its payload, the others nothing, and the wrong variant panics
	assertEquals(
		read,
		[
			Some(OPENED),
			Some(SENT),
			Some(DELIVERY),
			Some(LINK),
			Some(LINK),
			Some(FINISHED),
		],
		"each accessor should read its own variant's payload",
	);

	assertEquals(
		taken,
		[OPENED, SENT, DELIVERY, LINK, LINK, FINISHED],
		"each unwrap should take it",
	);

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

	assertThrows(
		() => expectFinished(Linked(LINK), "a finish"),
		Panic,
		"a finish",
		"expectFinished should panic with its message on another variant",
	);
});

Deno.test("toJSON writes a record as its kind beside its fields, and survives a round trip", () => {
	// Given: one record of each kind, one with no label
	const records = [Opened({ subject: 2 }), ...RECORDS.slice(1)];

	// When: they go through JSON
	const json: unknown = JSON.parse(JSON.stringify(records));

	// Then: each is its kind beside its fields, an absent label left out
	assertEquals(
		json,
		[
			{ kind: "Opened", subject: 2 },
			{ kind: "Sent", ...SENT },
			{ kind: "Delivery", ...DELIVERY },
			{ kind: "Linked", ...LINK },
			{ kind: "Unlinked", ...LINK },
			{ kind: "Finished", ...FINISHED },
		],
		"each record should serialize as its kind and fields",
	);
});
