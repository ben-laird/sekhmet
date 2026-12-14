/**
 * nun's intrinsics are out of reach: a reach walk from every public view,
 * operator sink, graph handle, audience and `meta`, in both forms, reaches
 * no kernel node, no sealed kernel or anything in one, no seal function and
 * no tracer, and hands none of them to a probe; nor does a walk from the
 * functions nun hands a caller's panic runtime (#357, nun R32).
 */

import { reach } from "@~/tests/support/reach.ts";
import {
	definePanicRuntime,
	type PanicBoundary,
	type PanicRuntime,
} from "@sekhmet/panic";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { channel } from "@/src/channel/channel.ts";
import * as mainOperators from "@/src/receiver/main/operator.ts";
import * as mini from "@/src/receiver/mini/mod.ts";
import * as miniSender from "@/src/sender/mini/mod.ts";
import type { Tracer } from "@/src/trace/trace.ts";
import { Nun } from "./nun.ts";
import * as seal from "./seal.ts";

/** How many calls deep each walk goes: a factory's product's methods' results. */
const CALLS = 2;

/** How many values a walk may visit; generous, so it finishes. */
const BUDGET = 50_000;

/** A panic runtime whose hook swallows the panics the walk's probes provoke. */
function quietRuntime(): PanicRuntime {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return panics;
}

/** A tracer of the test's own, which numbers what it hears and keeps nothing. */
function countingTracer(): Tracer {
	let next = 0;
	return {
		open: () => ++next,
		fact: () => ++next,
		begin: () => ++next,
		end: () => {},
		identify: () => {},
	};
}

/**
 * Everything a factory's views keep sealed: their kernels and each part of
 * one that isn't handed out on purpose (an audience, a lifetime and the
 * caller's own runtime are), the places behind them, and the tracers; and,
 * to show the walk got that far, each receiver's lifetime, which
 * `lifetime(receiver)` hands out.
 */
function intrinsicsLog(): {
	readonly intrinsics: Set<unknown>;
	readonly lifetimes: Set<unknown>;
	readonly receiver: <V extends mini.Receiver<unknown, unknown>>(view: V) => V;
	readonly sender: <V extends object>(view: V) => V;
	readonly sink: <V extends object>(view: V) => V;
} {
	const intrinsics = new Set<unknown>(Object.values(seal));
	const lifetimes = new Set<unknown>();
	return {
		intrinsics,
		lifetimes,
		receiver: (view) => {
			const kernel = seal.openReceiver(view);
			lifetimes.add(kernel.lifetime);
			const place = kernel.census.place();
			for (const part of [
				kernel,
				kernel.observe,
				kernel.census,
				kernel.census.place,
				kernel.census.watch,
				place,
				place.miniHandle,
				place.mainHandle,
				kernel.tracer,
			]) {
				if (part !== undefined) intrinsics.add(part);
			}
			return view;
		},
		sender: (view) => {
			const kernel = seal.trySender(view);
			if (kernel !== undefined) intrinsics.add(kernel).add(kernel.send);
			return view;
		},
		sink: (view) => {
			const kernel = seal.trySink(view);
			if (kernel !== undefined) {
				intrinsics.add(kernel).add(kernel.place).add(kernel.place());
			}
			return view;
		},
	};
}

/** An operator's mini sink, kept from its `start`. */
function miniSinkOf(source: mini.Receiver<number, unknown>): object {
	let kept: object = {};
	mini.operator({
		source,
		start: (sink: mini.OperatorSink<number, unknown>) => {
			kept = sink;
			return { observer: () => {} };
		},
	});
	return kept;
}

/** An operator's main sink, kept from its `start`. */
function mainSinkOf(source: mini.Receiver<number, unknown>): object {
	let kept: object = {};
	mainOperators.operator({
		source,
		start: (sink: mainOperators.OperatorSink<number, unknown>) => {
			kept = sink;
			return { observer: () => {} };
		},
	});
	return kept;
}

Deno.test("no route from a view, sink, handle, audience or meta reaches nun's intrinsics", () => {
	// Given: factories for every public value that leads toward a node, each logging its kernel
	const log = intrinsicsLog();
	const traced = (): ReturnType<typeof mini.channel<number>> => {
		const tracer = countingTracer();
		log.intrinsics.add(tracer);
		return mini.channel<number>({ panics: quietRuntime(), tracer });
	};
	const miniChannel = (): ReturnType<typeof mini.channel<number>> => {
		return mini.channel<number>({ panics: quietRuntime() });
	};
	const mainChannel = (): ReturnType<typeof channel<number>> => {
		return channel<number>({ panics: quietRuntime() });
	};
	const roots: Record<string, () => unknown> = {
		miniReceiver: () => log.receiver(miniChannel().receiver),
		miniSender: () => log.sender(miniChannel().sender),
		mainReceiver: () => log.receiver(mainChannel().receiver),
		mainSender: () => log.sender(mainChannel().sender),
		tracedReceiver: () => log.receiver(traced().receiver),
		tracedOutput: () => {
			return log.receiver(mini.map(log.receiver(traced().receiver), String));
		},
		mapped: () => log.receiver(mini.map(miniChannel().receiver, String)),
		miniSink: () => log.sink(miniSinkOf(log.receiver(traced().receiver))),
		mainSink: () => log.sink(mainSinkOf(log.receiver(traced().receiver))),
		handle: () => mini.graphNode(log.receiver(traced().receiver)),
		mainHandle: () => log.receiver(mainChannel().receiver).meta.node(),
		receiverAudience: () => mini.audience(log.receiver(traced().receiver)),
		senderAudience: () => mini.audience(log.sender(traced().sender)),
		mainMeta: () => log.receiver(mainChannel().receiver).meta,
		senderMeta: () => log.sender(mainChannel().sender).meta,
		presence: () => {
			return mini.audience(log.receiver(miniChannel().receiver)).presence();
		},
	};

	// When: the walk goes as far as it can from them
	const walk = reach({ roots, calls: CALLS, budget: BUDGET });

	// Then: it finished, and reached and handed out no node and no intrinsic
	assertFalse(walk.exhausted, "the walk should finish within its budget");

	const found = [...walk.reached, ...walk.handed].filter(([value]) => {
		return value instanceof Nun || log.intrinsics.has(value);
	});

	assertEquals(
		found.map(([, route]) => route),
		[],
		"no route should reach a node, a kernel, a seal function or a tracer",
	);

	assert(
		[...log.lifetimes].some((lifetime) => walk.reached.has(lifetime)),
		"the walk should reach what a logged receiver hands out, its lifetime",
	);
});

/**
 * A runtime that wraps a real one and records what nun hands it: each
 * function passed to `catchUnwind`, and what each returned.
 */
function recordingRuntime(): {
	readonly panics: PanicBoundary;
	readonly handed: (() => unknown)[];
	readonly returned: unknown[];
} {
	const real = quietRuntime();
	const handed: (() => unknown)[] = [];
	const returned: unknown[] = [];
	return {
		panics: {
			catchUnwind: (fn) => {
				handed.push(fn);
				return real.catchUnwind(() => {
					const value = fn();
					returned.push(value);
					return value;
				});
			},
			resumeUnwind: real.resumeUnwind,
		},
		handed,
		returned,
	};
}

Deno.test("no route from what nun hands a caller's runtime reaches nun's intrinsics", () => {
	// Given: a traced channel, a map, an operator and a derived sender on a recording runtime, driven once
	const log = intrinsicsLog();
	const returned: unknown[] = [];
	const handedToRuntime = (): unknown => {
		const runtime = recordingRuntime();
		const tracer = countingTracer();
		log.intrinsics.add(tracer);
		const { sender, receiver } = mini.channel<number>({
			panics: runtime.panics,
			tracer,
		});
		log.receiver(receiver);
		mini.subscribe(log.receiver(mini.map(receiver, String)), () => {});
		mini.subscribe(log.receiver(mini.filter(receiver, Boolean)), () => {});
		log.sink(miniSinkOf(receiver));
		const doubled = log.sender(
			miniSender.preprocess(sender, (n: number) => n * 2),
		);
		sender.send(1);
		doubled.send(1);
		returned.push(...runtime.returned);
		return [...runtime.handed];
	};

	// When: the walk goes as far as it can from every function the runtime was handed
	const walk = reach({
		roots: { handedToRuntime },
		calls: CALLS,
		budget: BUDGET,
	});

	// Then: it finished, reached nothing of nun's, and nun's work returned nothing to the runtime
	assertFalse(walk.exhausted, "the walk should finish within its budget");

	const found = [...walk.reached, ...walk.handed].filter(([value]) => {
		return value instanceof Nun || log.intrinsics.has(value);
	});

	assertEquals(
		found.map(([, route]) => route),
		[],
		"no route from the runtime's functions should reach nun's intrinsics",
	);

	assertEquals(
		returned.filter((value) => value !== undefined),
		[],
		"nun's work should return nothing to the runtime",
	);
});
