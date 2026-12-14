/**
 * The search and filter islands from the design sketch
 * (`playground/nun-example.ts`), as an executable example: two islands of
 * one page each own a sender, and one graph merges, filters, debounces and
 * stamps what they send. The same wiring runs on any scheduler; here it
 * runs on virtual time, so the whole timeline plays inside `run()`.
 */

import * as core from "@sekhmet/enum/core/mini";
import {
	channel,
	type Ending,
	type Envelope,
	type Receiver,
	type Scheduler,
	type Sender,
	type Signal,
	stamp,
	VirtualScheduler,
} from "@sekhmet/nun";

import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import { assertEquals } from "@std/assert";

interface Filter {
	readonly tag: string;
}

type Query =
	| { readonly kind: "text"; readonly text: string }
	| { readonly kind: "filter"; readonly filter: Filter };
// {}

/** The search island: types "react" a key every 80ms, then closes. */
function mountSearchIsland({
	emit,
	scheduler,
}: {
	readonly emit: Sender<string>;
	readonly scheduler: Scheduler;
}): void {
	const keys = ["r", "re", "rea", "reac", "react"];
	keys.forEach((key, i) => {
		scheduler.schedule({ work: () => void emit.send(key), delay: i * 80 });
	});
	scheduler.schedule({ work: () => emit.close(), delay: keys.length * 80 });
}

/** The filter island: picks two tags, then closes. */
function mountFilterIsland({
	emit,
	scheduler,
}: {
	readonly emit: Sender<Filter>;
	readonly scheduler: Scheduler;
}): void {
	scheduler.schedule({
		work: () => void emit.send({ tag: "open-source" }),
		delay: 120,
	});
	scheduler.schedule({
		work: () => void emit.send({ tag: "typescript" }),
		delay: 300,
	});
	scheduler.schedule({ work: () => emit.close(), delay: 360 });
}

/** How a subscriber renders the end of the stamped graph. */
function renderEnd(outcome: Outcome<Ending>): string {
	if (outcome.isPanicked()) {
		return `a bug upstream: ${String(outcome.unwrapPanicked())}`;
	}
	return core.match(outcome.unwrap())({
		Done: () => "(done)",
		Closed: ({ by }) => `severed by ${by}`,
	});
}

/** How a reader renders each stamped query. */
function renderQuery({ seq, time, payload }: Envelope<Query>): string {
	const what =
		payload.kind === "text"
			? `search "${payload.text}"`
			: `filter #${payload.filter.tag}`;
	return `#${seq} (+${time}ms) ${what}`;
}

/** How a subscriber renders each signal of the stamped graph. */
function render(signal: Signal<Envelope<Query>>): string {
	return core.match(signal)({ Next: renderQuery, Ended: renderEnd });
}

/** Builds the graph, mounts both islands, and records what the edge hears. */
function playIslands(
	wire: (options: {
		readonly search: Receiver<string>;
		readonly filters: Receiver<Filter>;
		readonly scheduler: Scheduler;
	}) => Receiver<Envelope<Query>>,
): { readonly scheduler: VirtualScheduler; readonly heard: string[] } {
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const search = channel<string>({ panics });
	const filters = channel<Filter>({ panics });
	const enveloped = wire({
		search: search.receiver,
		filters: filters.receiver,
		scheduler,
	});
	const heard: string[] = [];
	enveloped.subscribe((signal) => void heard.push(render(signal)));
	mountSearchIsland({ emit: search.sender, scheduler });
	mountFilterIsland({ emit: filters.sender, scheduler });
	scheduler.run();
	return { scheduler, heard };
}

Deno.test("the sketch's graph: one debounce over the merge swallows a filter that lands mid-burst", () => {
	// Given: the sketch's wiring, debouncing after the merge

	// When: both islands play on virtual time
	const { heard, scheduler } = playIslands(({ search, filters, scheduler }) => {
		return search
			.map((text): Query => ({ kind: "text", text }))
			.merge([filters.map((filter): Query => ({ kind: "filter", filter }))])
			.filter((query) => query.kind !== "text" || query.text.length >= 2)
			.debounce({ delay: 40, scheduler })
			.through(stamp({ scheduler }));
	});

	// Then: each burst's last query passed, 40ms after it; both filters were
	// replaced by a keystroke inside the quiet window, and the merge ended
	// only when its last arm, the search island, closed
	assertEquals(
		heard,
		[
			'#0 (+200ms) search "rea"',
			'#1 (+280ms) search "reac"',
			'#2 (+360ms) search "react"',
			"severed by sender",
		],
		"each burst's last query should pass, 40ms after it",
	);

	assertEquals(
		scheduler.now(),
		400,
		"the run should end when the last debounce fires",
	);
});

Deno.test("debouncing only the search arm lets every filter through", () => {
	// Given: the same islands, debouncing the keystrokes before the merge

	// When: both islands play on virtual time
	const { heard } = playIslands(({ search, filters, scheduler }) => {
		return search
			.map((text): Query => ({ kind: "text", text }))
			.filter((query) => query.kind !== "text" || query.text.length >= 2)
			.debounce({ delay: 40, scheduler })
			.merge([filters.map((filter): Query => ({ kind: "filter", filter }))])
			.through(stamp({ scheduler }));
	});

	// Then: both filters passed the moment they were picked, between the
	// debounced searches
	assertEquals(
		heard,
		[
			"#0 (+120ms) filter #open-source",
			'#1 (+120ms) search "re"',
			'#2 (+200ms) search "rea"',
			'#3 (+280ms) search "reac"',
			"#4 (+300ms) filter #typescript",
			'#5 (+360ms) search "react"',
			"severed by sender",
		],
		"every filter should pass the moment it was picked",
	);
});

Deno.test("the async edge reads the same timeline with for await", async () => {
	// Given: the sketch's graph, read by a for await loop started before the run
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	const search = channel<string>({ panics });
	const filters = channel<Filter>({ panics });
	const enveloped = search.receiver
		.map((text): Query => ({ kind: "text", text }))
		.merge([
			filters.receiver.map((filter): Query => ({ kind: "filter", filter })),
		])
		.filter((query) => query.kind !== "text" || query.text.length >= 2)
		.debounce({ delay: 40, scheduler })
		.through(stamp({ scheduler }));
	// {}
	const queries = enveloped.values();

	// When: the islands play synchronously, then the loop drains what they sent
	mountSearchIsland({ emit: search.sender, scheduler });
	mountFilterIsland({ emit: filters.sender, scheduler });
	scheduler.run();
	const heard: string[] = [];
	for await (const query of queries) {
		heard.push(renderQuery(query));
	}
	heard.push(renderEnd(await queries.ended.wait()));

	// Then: the loop read the same queries the listener did, and ended the end
	assertEquals(
		heard,
		[
			'#0 (+200ms) search "rea"',
			'#1 (+280ms) search "reac"',
			'#2 (+360ms) search "react"',
			"severed by sender",
		],
		"the loop should read what the listener heard, the end last",
	);
});
