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

/** The label the diamond's source channel is opened with. */
const SOURCE_LABEL = "source";

/** The label nun gives a `map`'s node. */
const MAP_LABEL = "map";

/** The label nun gives a `merge`'s node. */
const MERGE_LABEL = "merge";

/** The diamond's source's subject id: it opens first. */
const SOURCE = 1;

/** The left map's subject id: it opens second. */
const LEFT = 2;

/** The right map's subject id: it opens third. */
const RIGHT = 3;

/** The tail's (the merge's) subject id: it opens last. */
const TAIL = 4;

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

/**
 * A diamond, `source → left, right → tail`, traced, with a subscriber at
 * its tail; its nodes open in that order, `SOURCE` to `TAIL`.
 */
function tracedDiamond(): Diamond {
	const panics = definePanicRuntime();
	const { tracer, trace } = tracing({ panics });
	const { receiver: source } = channel<number>({
		panics,
		tracer,
		label: SOURCE_LABEL,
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
		[SOURCE, LEFT, RIGHT, TAIL].length,
		"the diamond should open four nodes",
	);

	assertEquals(
		graph(events),
		{
			nodes: [
				{ id: SOURCE, label: SOURCE_LABEL, finished: false },
				{ id: LEFT, label: MAP_LABEL, finished: false },
				{ id: RIGHT, label: MAP_LABEL, finished: false },
				{ id: TAIL, label: MERGE_LABEL, finished: false },
			],
			links: [
				{ from: SOURCE, to: LEFT },
				{ from: SOURCE, to: RIGHT },
				{ from: LEFT, to: TAIL },
				{ from: RIGHT, to: TAIL },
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
			{ from: SOURCE, to: LEFT },
			{ from: SOURCE, to: RIGHT },
		],
		"closing the tail should leave the maps reading the source",
	);

	assertEquals(
		unlinked,
		[
			{ kind: "Unlinked", from: RIGHT, to: TAIL },
			{ kind: "Unlinked", from: LEFT, to: TAIL },
			{ kind: "Unlinked", from: SOURCE, to: LEFT },
			{ kind: "Unlinked", from: SOURCE, to: RIGHT },
		],
		"every link should be unlinked, the tail's first, each in reverse order of linking",
	);

	assertEquals(
		graph(trace.events()),
		{
			nodes: [
				{ id: SOURCE, label: SOURCE_LABEL, finished: false },
				{ id: LEFT, label: MAP_LABEL, finished: true },
				{ id: RIGHT, label: MAP_LABEL, finished: true },
				{ id: TAIL, label: MERGE_LABEL, finished: true },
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
		[SOURCE, TAIL, TAIL],
		"each handle should be named by its node's subject id",
	);

	assertEquals(
		trace.idOf(stranger.meta.node()).isNone(),
		true,
		"an untraced node's handle should have no id",
	);
});
