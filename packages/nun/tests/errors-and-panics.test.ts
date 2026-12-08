/**
 * Errors and panics in a price ticker. An expected failure is a value: the
 * quote feed is a `channel<Quote, FeedError>`, its poller ends it with
 * `fail(error)`, and the ticker matches every terminal, and every kind of
 * error, exhaustively. A bug is a panic: a parser that throws inside `map`
 * ends that branch of the graph with `Panicked`, and a display that throws
 * is unsubscribed, while the feed and its other listeners flow on. Each
 * panic is reported once, through the panic runtime's hook.
 *
 * Exercises `@sekhmet/nun`'s typed `Failed`, `Panicked`, `merge`'s failure
 * rule and the subscription status, with `@sekhmet/panic`'s runtime hook.
 */

import { match } from "@sekhmet/enum/core/mini";
import { channel, type Signal } from "@sekhmet/nun";
import { isPanicked } from "@sekhmet/nun/signal/mini";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** One quote: a symbol and its price in cents. */
interface Quote {
	readonly symbol: string;
	readonly cents: number;
}

/** Why the quote feed's poller gave up: expected, so typed. */
type FeedError =
	| { readonly kind: "timeout"; readonly afterMs: number }
	| { readonly kind: "http"; readonly status: number };
// {}

/** The quote every scenario starts with. */
const ACME: Quote = { symbol: "ACME", cents: 1250 };

/** The HTTP status the poller fails with when the server is down. */
const SERVICE_UNAVAILABLE = 503;

/** How the ticker shows one signal of the quote feed. */
function ticker(signal: Signal<Quote, FeedError>): string {
	return match(signal)({
		Next: ({ symbol, cents }) => `${symbol} ${cents / 100}`,
		Done: () => "market closed",
		Failed: (error) => {
			return describeFeedError(error);
		},
		Closed: ({ by }) => `feed closed by ${by}`,
		Panicked: () => "ticker bug",
	});
}

/** How the ticker words each kind of feed error. */
function describeFeedError(error: FeedError): string {
	switch (error.kind) {
		case "timeout": {
			return `feed timed out after ${error.afterMs}ms`;
		}
		case "http": {
			return `feed down (HTTP ${error.status})`;
		}
	}
}

/** A panic runtime whose hook records what it reports instead of printing. */
function quietRuntime(): {
	readonly panics: PanicRuntime;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	return { panics, reported };
}

Deno.test("a poller's typed failure reaches the ticker as Failed, and ends the feed", () => {
	// Given: a quote feed that can fail with a FeedError, and a ticker on it
	const feed = channel<Quote, FeedError>({ panics: definePanicRuntime() });
	const shown: string[] = [];
	feed.receiver.subscribe((signal) => void shown.push(ticker(signal)));

	// When: the poller sends one quote, the server goes down, and the poller
	// tries once more
	feed.sender.send(ACME);
	feed.sender.fail({ kind: "http", status: SERVICE_UNAVAILABLE });
	const retry = feed.sender.send(ACME);

	// Then: the ticker showed the quote and the typed error; the feed had
	// ended, so the retry was refused
	assertEquals(
		shown,
		["ACME 12.5", `feed down (HTTP ${SERVICE_UNAVAILABLE})`],
		"the ticker should show the quote, then the failure",
	);

	assertEquals(retry.isErr(), true, "a send after fail should be refused");
});

Deno.test("a parser that throws inside map ends its branch with Panicked; the feed flows on", () => {
	// Given: a raw feed of JSON lines, a parsed branch over it, and a raw
	// logger listening to the feed itself
	const { panics, reported } = quietRuntime();
	const raw = channel<string>({ panics });
	const parsed = raw.receiver.map((line): Quote => JSON.parse(line));
	const kinds: string[] = [];
	parsed.subscribe(
		(signal) => void kinds.push(signal.isNext() ? "quote" : "end"),
	);
	let logged = 0;
	raw.receiver.subscribe(() => {
		logged += 1;
	});

	// When: a good line, a truncated one, then another good line arrive
	raw.sender.send(JSON.stringify(ACME));
	raw.sender.send('{"symbol":');
	raw.sender.send(JSON.stringify(ACME));

	// Then: the parsed branch heard one quote, then its end; the logger heard
	// all three lines; the panic was reported once
	assertEquals(
		kinds,
		["quote", "end"],
		"the parsed branch should end at the bad line",
	);

	assertEquals(
		logged,
		3,
		"the raw feed's other listener should hear every line",
	);

	assertEquals(
		reported.length,
		1,
		"the parser's panic should be reported once",
	);
});

Deno.test("the parsed branch's end says it was a bug, and holds what was thrown", () => {
	// Given: a parsed branch over a raw feed, keeping its last signal
	const { panics } = quietRuntime();
	const raw = channel<string>({ panics });
	const parsed = raw.receiver.map((line): Quote => JSON.parse(line));
	const ends: unknown[] = [];
	parsed.subscribe((signal) => {
		if (signal.isPanicked()) {
			ends.push(signal.unwrapPanicked());
		}
	});

	// When: a truncated line arrives
	raw.sender.send('{"symbol":');

	// Then: the branch ended with Panicked, a Panic caused by the parser's
	// SyntaxError (a foreign throw is wrapped at the boundary)
	assertEquals(ends.length, 1, "the branch should end with one Panicked");

	assertEquals(
		ends[0] instanceof Panic && ends[0].cause instanceof SyntaxError,
		true,
		"the Panicked payload should be a Panic caused by what the parser threw",
	);
});

Deno.test("a display that throws is unsubscribed; the other displays keep ticking", () => {
	// Given: a feed with a broken display that throws on every quote, and a
	// working one
	const { panics, reported } = quietRuntime();
	const feed = channel<Quote, FeedError>({ panics });
	let attempts = 0;
	const broken = feed.receiver.subscribe(() => {
		attempts += 1;
		throw new RangeError("display overflow");
	});
	const shown: string[] = [];
	feed.receiver.subscribe((signal) => void shown.push(ticker(signal)));

	// When: two quotes arrive, then the market closes
	feed.sender.send(ACME);
	feed.sender.send({ ...ACME, cents: 1300 });
	feed.sender.done();

	// Then: the broken display ran once and was unsubscribed, its status
	// holding the panic; the working one showed everything
	assertEquals(attempts, 1, "the broken display should run only once");

	assertEquals(
		broken.status().isEndedAnd((terminal) => isPanicked(terminal)),
		true,
		"the broken display's status should be Ended(Panicked)",
	);

	assertEquals(
		shown,
		["ACME 12.5", "ACME 13", "market closed"],
		"the working display should show every signal",
	);

	assertEquals(
		reported.length,
		1,
		"the display's panic should be reported once",
	);
});

Deno.test("one exchange failing ends the merged feed at once", () => {
	// Given: two exchanges' feeds merged into one ticker
	const panics = definePanicRuntime();
	const nyse = channel<Quote, FeedError>({ panics });
	const lse = channel<Quote, FeedError>({ panics });
	const shown: string[] = [];
	nyse.receiver
		.merge(lse.receiver)
		.subscribe((signal) => void shown.push(ticker(signal)));
	// {}

	// When: the NYSE feed times out, then the LSE sends a quote
	nyse.sender.fail({ kind: "timeout", afterMs: 5000 });
	const fromLse = lse.sender.send(ACME);

	// Then: the merged ticker ended with the timeout and heard nothing more;
	// the LSE's own feed is untouched, so its send went through
	assertEquals(
		shown,
		["feed timed out after 5000ms"],
		"the first failure should end the merge",
	);

	assertEquals(
		fromLse.isOk(),
		true,
		"the other exchange's feed should stay open",
	);
});
