/**
 * Search as you type: a text box's sender feeds a graph that trims each
 * keystroke, drops queries too short to search, waits for the typist to
 * pause, and turns what is left into a search request. The graph takes its
 * scheduler as an argument, so the same wiring runs on a
 * `VirtualScheduler`, where a whole typing session plays inside one
 * synchronous `run()`, and on the runtime's real timers.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `map`, `filter`, `debounce`,
 * `subscribe`, `VirtualScheduler` and `realScheduler`.
 */

import {
	channel,
	type Receiver,
	realScheduler,
	type Scheduler,
	type Sender,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** How long the typist must pause before a query is searched, in ms. */
const QUIET_PERIOD = 300;

/** The shortest query worth sending to the server. */
const MIN_QUERY_LENGTH = 2;

/** What the search box asks the server for. */
interface SearchRequest {
	readonly query: string;
	readonly limit: number;
}

/** How many results each request asks for. */
const RESULT_LIMIT = 10;

/**
 * Wires the search box's text into search requests: trim, drop short
 * queries, wait for a pause, then build the request.
 */
function searchRequests({
	text,
	scheduler,
}: {
	readonly text: Receiver<string>;
	readonly scheduler: Scheduler;
}): Receiver<SearchRequest> {
	return text
		.map((raw) => raw.trim())
		.filter((query) => query.length >= MIN_QUERY_LENGTH)
		.debounce({ delay: QUIET_PERIOD, scheduler })
		.map((query): SearchRequest => ({ query, limit: RESULT_LIMIT }));
	// {}
}

/** One keystroke: what the box holds after it, and when it lands. */
interface Keystroke {
	readonly at: number;
	readonly text: string;
}

/** Schedules each keystroke as a send from the search box. */
function typeInto({
	box,
	keystrokes,
	scheduler,
}: {
	readonly box: Sender<string>;
	readonly keystrokes: readonly Keystroke[];
	readonly scheduler: Scheduler;
}): void {
	for (const { at, text } of keystrokes) {
		scheduler.schedule({ work: () => void box.send(text), delay: at });
	}
}

/** Subscribes a listener that records each request with the time it left. */
function recordRequests({
	requests,
	scheduler,
}: {
	readonly requests: Receiver<SearchRequest>;
	readonly scheduler: Scheduler;
}): string[] {
	const sent: string[] = [];
	requests.subscribe((signal) => {
		if (signal.isNext()) {
			sent.push(`${signal.unwrap().query}@${scheduler.now()}`);
		}
	});
	return sent;
}

Deno.test("a typing session sends one request per pause, never a short query", () => {
	// Given: the search graph on virtual time, and a typist who types "d",
	// "de", "den", pauses, then adds "o" and pauses again
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const requests = searchRequests({ text: box.receiver, scheduler });
	const sent = recordRequests({ requests, scheduler });
	typeInto({
		box: box.sender,
		scheduler,
		keystrokes: [
			{ at: 0, text: "d" },
			{ at: 100, text: "de" },
			{ at: 200, text: "den" },
			{ at: 1000, text: "deno" },
		],
	});

	// When: the whole session plays in one synchronous run
	scheduler.run();

	// Then: "den" left one quiet period after its keystroke, "deno" one
	// after its own; "d" was too short, and "de" was replaced mid-burst
	assertEquals(
		sent,
		["den@500", "deno@1300"],
		"each pause should send exactly the query typed before it",
	);
});

Deno.test("whitespace the typist adds doesn't make a different query", () => {
	// Given: the search graph, and a typist who types "deno", then a space
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const requests = searchRequests({ text: box.receiver, scheduler });
	const sent = recordRequests({ requests, scheduler });
	typeInto({
		box: box.sender,
		scheduler,
		keystrokes: [
			{ at: 0, text: "deno" },
			{ at: 500, text: "deno " },
		],
	});

	// When: the session plays
	scheduler.run();

	// Then: both pauses sent "deno": the graph trims, but has no way to drop
	// a query equal to the last one sent
	assertEquals(
		sent,
		["deno@300", "deno@800"],
		"the trimmed query should be sent once per pause, repeated or not",
	);
});

Deno.test("closing the box sends the query still waiting, then ends", () => {
	// Given: the search graph, a listener recording every signal, and a
	// typist who types "deno" and leaves the page 100ms later
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const requests = searchRequests({ text: box.receiver, scheduler });
	const heard: string[] = [];
	requests.subscribe((signal) => {
		if (signal.isNext()) {
			heard.push(`search ${signal.unwrap().query}@${scheduler.now()}`);
		} else if (signal.unwrapEnded().isOkAnd((end) => end.isClosed())) {
			heard.push(`closed@${scheduler.now()}`);
		}
	});
	typeInto({
		box: box.sender,
		scheduler,
		keystrokes: [{ at: 0, text: "deno" }],
	});
	scheduler.schedule({ work: () => box.sender.close(), delay: 100 });

	// When: the session plays
	scheduler.run();

	// Then: the waiting query went out the moment the box closed, before the
	// end, and not a quiet period later
	assertEquals(
		heard,
		["search deno@100", "closed@100"],
		"a pending query should flush before the end",
	);
});

Deno.test("the same graph runs on the runtime's real timers", async () => {
	// Given: the search graph on the real scheduler, and a promise that
	// settles with the first request
	const scheduler = realScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const requests = searchRequests({ text: box.receiver, scheduler });
	const first = new Promise<SearchRequest>((resolve) => {
		requests.subscribe((signal) => {
			if (signal.isNext()) {
				resolve(signal.unwrap());
			}
		});
	});

	// When: the typist types one query and stops
	box.sender.send("deno");
	const request = await first;

	// Then: the request left once the real quiet period passed
	assertEquals(
		request,
		{ query: "deno", limit: RESULT_LIMIT },
		"the real scheduler should deliver the same request as virtual time",
	);
});
