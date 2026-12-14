/**
 * `snapshot` from mini: it walks mini handles, as `graphNode(view)` hands
 * them out, into the same plain data a walk from the node's main handles
 * gives, since a snapshot holds no handle of either form.
 */

import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import * as main from "@/src/receiver/main/mod.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { subscribe } from "@/src/receiver/mini/core.ts";
import { graphNode } from "@/src/receiver/mini/graph-node.ts";
import { filter, map } from "@/src/receiver/mini/transform.ts";
import { snapshot } from "./graph.ts";

/** The label of the channel in these tests. */
const CLICKS = "clicks";

Deno.test("a snapshot from mini handles is the one from main handles", () => {
	// Given: a named channel read by a map, and by a filter with a subscriber
	const { receiver } = channel<number>({
		panics: definePanicRuntime(),
		label: CLICKS,
	});
	map(receiver, (n) => n * 2);
	subscribe(
		filter(receiver, (n) => n > 0),
		() => {},
	);

	// When: it is walked down from the mini handle, then from the main one
	const fromMini = snapshot({ from: [graphNode(receiver)], direction: "down" });
	const fromMain = snapshot({
		from: [main.Receiver.fromMini(receiver).meta.node()],
		direction: "down",
	});

	// Then: both give the same nodes and links
	assertEquals(
		fromMini,
		fromMain,
		"a snapshot should not depend on the form of the handles it walks",
	);

	assertEquals(
		fromMini.nodes.map(({ label }) => label),
		[CLICKS, "map", "filter"],
		"the walk should reach the channel, then its map and filter",
	);
});
