/**
 * `Listener`: its constructors, predicates, accessor and unwraps, which
 * tell an operator reading a node, and the node it feeds, from a plain
 * subscription.
 */

import { Enum, match, unionKinds } from "@sekhmet/enum/core/mini";
import { isNone, isSome } from "@sekhmet/enum/option/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import type { GraphNode } from "@/src/graph/mini/graph.ts";
import { channel } from "@/src/receiver/mini/channel.ts";
import { graphNode } from "@/src/receiver/mini/graph-node.ts";
import { map } from "@/src/receiver/mini/transform.ts";
import { operator } from "./accessors.ts";
import { Listener, Operator, Subscriber } from "./core.ts";
import { isOperator, isOperatorAnd, isSubscriber } from "./predicates.ts";
import { expectOperator, unwrapOperator } from "./unwrap.ts";

/** A map's node: what an `Operator` listener carries in these tests. */
function mapNode(): GraphNode {
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	return graphNode(map(receiver, (n) => n * 2));
}

Deno.test("each constructor builds its variant of Listener", () => {
	// Given: one listener of each kind
	const listeners = [Operator({ node: mapNode() }), Subscriber()];

	// When: their kinds are read
	const kinds = listeners.map((listener) => unionKinds(listener));

	// Then: each is a Listener and an Enum, of its own kind
	for (const listener of listeners) {
		assertInstanceOf(
			listener,
			Listener,
			"each constructor should build a Listener",
		);

		assertInstanceOf(listener, Enum, "each Listener should be an Enum");
	}

	assertEquals(
		kinds,
		["Operator", "Subscriber"],
		"each constructor should build its own variant",
	);
});

Deno.test("the predicates tell Operator from Subscriber, and test the node", () => {
	// Given: an Operator and a Subscriber
	const reading = Operator({ node: mapNode() });
	const subscribed = Subscriber();

	// When: each predicate tests both
	const tested = [
		isOperator(reading),
		isOperator(subscribed),
		isSubscriber(reading),
		isSubscriber(subscribed),
	];

	// Then: each holds only for its variant, and the And form tests the node
	assertEquals(
		tested,
		[true, false, false, true],
		"each predicate should hold only for its own variant",
	);

	assertEquals(
		isOperatorAnd(reading, ({ node }) => !node.ended()),
		true,
		"isOperatorAnd should hold for an open operator's node",
	);

	assertEquals(
		isOperatorAnd(subscribed, () => true),
		false,
		"isOperatorAnd should fail on a Subscriber",
	);
});

Deno.test("the accessor and unwraps read an Operator's node, or panic", () => {
	// Given: an Operator and a Subscriber
	const node = mapNode();
	const reading = Operator({ node });
	const subscribed = Subscriber();

	// When: the Operator is read and unwrapped
	const read = operator(reading);
	const taken = unwrapOperator(reading);

	// Then: both give its node, and the Subscriber gives nothing or panics
	assertEquals(isSome(read), true, "the accessor should read an Operator");

	assertStrictEquals(taken.node, node, "the unwrap should take its node");

	assertEquals(
		isNone(operator(subscribed)),
		true,
		"the accessor should read nothing from a Subscriber",
	);

	assertThrows(
		() => expectOperator(subscribed, "an operator"),
		Panic,
		"an operator",
		"expectOperator should panic with its message on a Subscriber",
	);
});

Deno.test("match runs the listener's own arm", () => {
	// Given: arms for both variants
	const describe = (listener: Listener<GraphNode>): string => {
		return match(listener)({
			Operator: ({ node }) => `operator of ${node.sources().length}`,
			Subscriber: () => "subscriber",
		});
	};

	// When: each kind is described
	const described = [Operator({ node: mapNode() }), Subscriber()].map(describe);

	// Then: each ran its own arm
	assertEquals(
		described,
		["operator of 1", "subscriber"],
		"match should run each listener's own arm",
	);
});
