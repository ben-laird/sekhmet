/**
 * The topology a trace records: a traced diamond opens four nodes and
 * makes four links, closing it from the tail unlinks every one, `graph`
 * folds those records into plain data, and `trace.idOf` names a graph
 * handle by the subject id its node opened with.
 */

import { channel, type Receiver } from "@sekhmet/nun";
import * as mini from "@sekhmet/nun/receiver/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import {
	type Trace,
	type TraceEvent,
	tracing,
} from "@/src/recorder/recorder.ts";
import { graph } from "./graph.ts";

/** The kind of each event's record, in order. */
function kinds(events: readonly TraceEvent[]): string[] {
	return events.map((event) => event.record.toJSON().kind);
}

/** The views of a traced diamond: a source, two maps of it, and their merge. */
interface Diamond {
	readonly source: Receiver<number>;
	readonly left: Receiver<number>;
	readonly right: Receiver<number>;
	readonly tail: Receiver<number>;
	readonly trace: Trace;
}

/** A diamond, `source → left, right → tail`, traced, with a subscriber at its tail. */
function tracedDiamond(): Diamond {
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { receiver: source } = channel<number>({
		panics,
		tracer,
		label: "source",
	});
	const left = source.map((n) => n + 1);
	const right = source.map((n) => n * 2);
	const tail = left.merge([right]);
	tail.subscribe(() => {});
	return { source, left, right, tail, trace };
}

Deno.test("a traced diamond opens four nodes and makes four links", () => {
	// Given: nothing yet

	// When: a diamond is built, traced
	const { trace } = tracedDiamond();

	// Then: four nodes opened, linked source to each map and each map to the merge
	const events = trace.events();

	assertEquals(
		kinds(events).filter((kind) => kind === "Opened").length,
		4,
		"the diamond should open four nodes",
	);

	assertEquals(
		graph(events),
		{
			nodes: [
				{ id: 1, label: "source", finished: false },
				{ id: 2, label: "map", finished: false },
				{ id: 3, label: "map", finished: false },
				{ id: 4, label: "merge", finished: false },
			],
			links: [
				{ from: 1, to: 2 },
				{ from: 1, to: 3 },
				{ from: 2, to: 4 },
				{ from: 3, to: 4 },
			],
		},
		"the graph should hold the diamond's four nodes and four links",
	);
});

Deno.test("closing the diamond from its tail unlinks every link, and graph has none", () => {
	// Given: a traced diamond
	const { left, right, tail, trace } = tracedDiamond();
	const act = trace.mark("act");

	// When: the tail closes, then the maps
	tail.close();
	const afterTail = graph(trace.events()).links;
	left.close();
	right.close();

	// Then: the tail's close unlinked the maps from it, and theirs the source from them;
	// a teardown releases in reverse, so the merge lets its last arm go first
	const unlinked = trace
		.since(act)
		.filter((event) => event.record.toJSON().kind === "Unlinked")
		.map((event) => event.record.toJSON());

	assertEquals(
		afterTail,
		[
			{ from: 1, to: 2 },
			{ from: 1, to: 3 },
		],
		"closing the tail should leave the maps reading the source",
	);

	assertEquals(
		unlinked,
		[
			{ kind: "Unlinked", from: 3, to: 4 },
			{ kind: "Unlinked", from: 2, to: 4 },
			{ kind: "Unlinked", from: 1, to: 2 },
			{ kind: "Unlinked", from: 1, to: 3 },
		],
		"every link should be unlinked, the tail's first, each in reverse order of linking",
	);

	assertEquals(
		graph(trace.events()),
		{
			nodes: [
				{ id: 1, label: "source", finished: false },
				{ id: 2, label: "map", finished: true },
				{ id: 3, label: "map", finished: true },
				{ id: 4, label: "merge", finished: true },
			],
			links: [],
		},
		"the graph should have no links, and every closed node finished",
	);
});

Deno.test("idOf names a handle of either form by its node's subject id", () => {
	// Given: a traced diamond
	const { source, tail, trace } = tracedDiamond();

	// When: its source's and tail's handles are looked up
	const sourceId = trace.idOf(source.meta.node());
	const tailId = trace.idOf(tail.meta.node());
	const miniTailId = trace.idOf(mini.graphNode(tail));

	// Then: each is the subject its node opened with, and a stranger's is None
	const { receiver: stranger } = channel<number>({
		panics: definePanicRuntime(),
	});

	assertEquals(
		[sourceId.unwrap(), tailId.unwrap(), miniTailId.unwrap()],
		[1, 4, 4],
		"each handle should be named by its node's subject id",
	);

	assertEquals(
		trace.idOf(stranger.meta.node()).isNone(),
		true,
		"an untraced node's handle should have no id",
	);
});
