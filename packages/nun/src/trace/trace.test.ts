/**
 * nun's side of the trace protocol, seen through a tracer of your own: a
 * traced channel opens its node and wraps each send and delivery in a
 * span, a delivery names the send that queued it, operators report to
 * their source's tracer, and presence streams report nothing.
 */

import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import type { NunRecordJson } from "@/src/trace-record/main/mod.ts";
import type { EventId, Tracer } from "./trace.ts";

/** One call a tracer heard: what it recorded, and how. */
interface Heard {
	readonly id: EventId;
	readonly as: "open" | "fact" | "begin" | "end";
	readonly record?: NunRecordJson;
	readonly causes?: readonly EventId[];
}

/**
 * A tracer that writes down each call, numbering subjects and events in
 * one sequence, so a test can read what a node told it.
 */
function recordingTracer(): {
	readonly tracer: Tracer;
	readonly heard: Heard[];
} {
	const heard: Heard[] = [];
	const next = (): EventId => heard.length + 1;
	const tracer: Tracer = {
		open: (describe) => {
			const id = next();
			heard.push({ id, as: "open", record: describe(id).toJSON() });
			return id;
		},
		fact: ({ record, causes = [] }) => {
			const id = next();
			heard.push({ id, as: "fact", record: record.toJSON(), causes });
			return id;
		},
		begin: ({ record, causes = [] }) => {
			const id = next();
			heard.push({ id, as: "begin", record: record.toJSON(), causes });
			return id;
		},
		end: () => {
			heard.push({ id: next(), as: "end" });
		},
	};
	return { tracer, heard };
}

Deno.test("a traced channel opens its node, and wraps each send and its delivery in spans", () => {
	// Given: a channel traced by a tracer of your own, with one subscriber
	const { tracer, heard } = recordingTracer();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
		label: "numbers",
	});
	receiver.subscribe(() => {});

	// When: a value is sent, then the stream is done
	sender.send(1);
	sender.done();

	// Then: the node opened, each send holds its delivery, which names it,
	// and the end's delivery finishes the node
	assertEquals(
		heard,
		[
			{
				id: 1,
				as: "open",
				record: { kind: "Opened", subject: 1, label: "numbers" },
			},
			{
				id: 2,
				as: "begin",
				record: { kind: "Sent", node: 1, signal: "Next" },
				causes: [],
			},
			{
				id: 3,
				as: "begin",
				record: { kind: "Delivery", node: 1, signal: "Next", observers: 1 },
				causes: [2],
			},
			{ id: 4, as: "end" },
			{ id: 5, as: "end" },
			{
				id: 6,
				as: "begin",
				record: { kind: "Sent", node: 1, signal: "Ended" },
				causes: [],
			},
			{
				id: 7,
				as: "begin",
				record: { kind: "Delivery", node: 1, signal: "Ended", observers: 1 },
				causes: [6],
			},
			{
				id: 8,
				as: "fact",
				record: { kind: "Finished", node: 1 },
				causes: [],
			},
			{ id: 9, as: "end" },
			{ id: 10, as: "end" },
		],
		"the node should open itself, trace each send and its delivery, and finish",
	);
});

Deno.test("an operator reports to its source's tracer, and a presence stream reports nothing", () => {
	// Given: a traced channel, a filter over it, and a presence stream of the filter
	const { tracer, heard } = recordingTracer();
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
	});
	const evens = receiver.filter((n) => n % 2 === 0);
	evens.meta
		.audience()
		.presence()
		.subscribe(() => {});
	// {}
	evens.subscribe(() => {});

	// When: an even value is sent
	sender.send(2);

	// Then: two nodes opened, the channel's and the filter's, and both traced the value
	const opened = heard.filter((call) => call.as === "open");
	const delivered = heard.filter((call) => call.record?.kind === "Delivery");

	assertEquals(
		opened.map((call) => call.record),
		[
			{ kind: "Opened", subject: 1 },
			{ kind: "Opened", subject: 2, label: "filter" },
		],
		"the channel and the filter should open, and the presence stream shouldn't",
	);

	assertEquals(
		delivered.map(
			(call) => call.record?.kind === "Delivery" && call.record.node,
		),
		[1, 2],
		"the value should be delivered by the channel's node, then the filter's",
	);
});

Deno.test("a tracer is handed no work of the node's: the node delivers each value once, whatever the tracer does", () => {
	/** The value sent. */
	const VALUE = 7;

	// Given: a tracer that keeps every argument a node hands it and does nothing else
	const handed: object[] = [];
	let next = 0;
	const tracer: Tracer = {
		open: () => ++next,
		fact: (fact) => {
			handed.push(fact);
			return ++next;
		},
		begin: (begin) => {
			handed.push(begin);
			return ++next;
		},
		end: (end) => {
			handed.push(end);
		},
	};
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
		tracer,
	});
	const values: number[] = [];
	receiver.subscribe((signal) => {
		signal.inspect((n) => void values.push(n));
	});

	// When: a value is sent, then the stream is done
	sender.send(VALUE);
	sender.done();

	// Then: the value was delivered once, and nothing the tracer kept can run the node's work
	const callable = handed.flatMap((argument) => {
		return Object.values(argument).filter((field) => {
			return typeof field === "function";
		});
	});

	assertEquals(
		values,
		[VALUE],
		"the node should deliver the value once, though the tracer ran nothing",
	);

	assertEquals(
		callable,
		[],
		"no argument a tracer is handed should hold a function",
	);
});
