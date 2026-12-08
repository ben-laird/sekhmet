/**
 * Errors and panics in a price ticker. An expected failure is a value: the
 * quote feed is a `channel<Result<Quote, FeedError>>`, its poller sends an
 * `Err` when it gives up, and `failFast()` turns the first `Err` into the
 * end of the stream, `Ended(Ok(Err(error)))`. The ticker matches every end
 * and every kind of error exhaustively. A bug is a panic: a parser that
 * throws inside `map` ends that branch of the graph with `Panicked`, and a
 * display that throws is unsubscribed, while the feed and its other
 * listeners flow on. Each panic is reported once, through the panic
 * runtime's hook.
 *
 * A merged ticker ends at the first exchange's failure, unless it asks to
 * keep the others (`onErr: "drain"`).
 *
 * Exercises `@sekhmet/nun`'s `failFast`, `Panicked` ends, `merge`'s failure
 * rule and its `onErr` option, and the subscription status, with
 * `@sekhmet/panic`'s runtime hook.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { channel, type Ending, type Signal } from "@sekhmet/nun";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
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

/** How long the poller waits before it gives up, in milliseconds. */
const TIMEOUT_MS = 5000;

/** How the ticker words the end of a feed that can fail. */
function tickerEnd(outcome: Outcome<Result<Ending, FeedError>>): string {
	if (outcome.isPanicked()) {
		return "ticker bug";
	}
	const end = outcome.unwrap();
	if (end.isErr()) {
		return describeFeedError(end.unwrapErr());
	}
	return core.match(end.unwrap())({
		Done: () => "market closed",
		Closed: ({ by }) => `feed closed by ${by}`,
	});
}

/** How the ticker shows one signal of the quote feed. */
function ticker(signal: Signal<Quote, Result<Ending, FeedError>>): string {
	return core.match(signal)({
		Next: ({ symbol, cents }) => `${symbol} ${cents / 100}`,
		Ended: tickerEnd,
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

Deno.test("a poller's Err reaches the ticker as the feed's end, through failFast", () => {
	// Given: a quote feed of Results, and a ticker on its fail-fast view
	const feed = channel<Result<Quote, FeedError>>({
		panics: definePanicRuntime(),
	});
	const shown: string[] = [];
	feed.receiver
		.failFast()
		.subscribe((signal) => void shown.push(ticker(signal)));
	// {}

	// When: the poller sends one quote, then the server goes down
	feed.sender.send(Ok(ACME));
	feed.sender.send(Err({ kind: "http", status: SERVICE_UNAVAILABLE }));

	// Then: the ticker showed the quote, then the typed error as its end
	assertEquals(
		shown,
		["ACME 12.5", `feed down (HTTP ${SERVICE_UNAVAILABLE})`],
		"the ticker should show the quote, then the failure",
	);
});

Deno.test("an Ok end is not success when it holds an Err: read the Result inside", () => {
	// Given: a fail-fast view of a quote feed, keeping its end
	const feed = channel<Result<Quote, FeedError>>({
		panics: definePanicRuntime(),
	});
	const ends: Outcome<Result<Ending, FeedError>>[] = [];
	feed.receiver.failFast().subscribe((signal) => {
		if (signal.isEnded()) ends.push(signal.unwrapEnded());
	});

	// When: the poller times out
	feed.sender.send(Err({ kind: "timeout", afterMs: TIMEOUT_MS }));

	// Then: the end's outcome is Ok (nothing panicked), and the Result in it
	// is the Err
	const [end] = ends;

	assertEquals(end?.isOk(), true, "a failure should not be a panic");

	assertEquals(
		end?.unwrap().isErr(),
		true,
		"the end should hold the poller's Err",
	);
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
	// Given: a parsed branch over a raw feed, keeping what its end panicked with
	const { panics } = quietRuntime();
	const raw = channel<string>({ panics });
	const parsed = raw.receiver.map((line): Quote => JSON.parse(line));
	const payloads: unknown[] = [];
	parsed.subscribe((signal) => {
		if (signal.isEndedAnd((outcome) => outcome.isPanicked())) {
			payloads.push(signal.unwrapEnded().unwrapPanicked());
		}
	});

	// When: a truncated line arrives
	raw.sender.send('{"symbol":');

	// Then: the branch ended with Panicked, a Panic caused by the parser's
	// SyntaxError (a foreign throw is wrapped at the boundary)
	assertEquals(payloads.length, 1, "the branch should end with one Panicked");

	assertEquals(
		payloads[0] instanceof Panic && payloads[0].cause instanceof SyntaxError,
		true,
		"the Panicked payload should be a Panic caused by what the parser threw",
	);
});

Deno.test("a display that throws is unsubscribed; the other displays keep ticking", () => {
	// Given: a feed with a broken display that throws on every quote, and a
	// working one
	const { panics, reported } = quietRuntime();
	const feed = channel<Result<Quote, FeedError>>({ panics });
	const quotes = feed.receiver.failFast();
	let attempts = 0;
	const broken = quotes.subscribe(() => {
		attempts += 1;
		throw new RangeError("display overflow");
	});
	const shown: string[] = [];
	quotes.subscribe((signal) => void shown.push(ticker(signal)));

	// When: two quotes arrive, then the market closes
	feed.sender.send(Ok(ACME));
	feed.sender.send(Ok({ ...ACME, cents: 1300 }));
	feed.sender.done();

	// Then: the broken display ran once and was unsubscribed, its status
	// holding the panic; the working one showed everything
	assertEquals(attempts, 1, "the broken display should run only once");

	assertEquals(
		broken.status().isEndedAnd((outcome) => outcome.isPanicked()),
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
	// Given: two exchanges' fail-fast feeds merged into one ticker
	const panics = definePanicRuntime();
	const nyse = channel<Result<Quote, FeedError>>({ panics });
	const lse = channel<Result<Quote, FeedError>>({ panics });
	const shown: string[] = [];
	nyse.receiver
		.failFast()
		.merge([lse.receiver.failFast()])
		.subscribe((signal) => void shown.push(ticker(signal)));
	// {}

	// When: the NYSE feed times out, then the LSE sends a quote
	nyse.sender.send(Err({ kind: "timeout", afterMs: TIMEOUT_MS }));
	const fromLse = lse.sender.send(Ok(ACME));

	// Then: the merged ticker ended with the timeout and heard nothing more;
	// the LSE's own feed is untouched, so its send went through
	assertEquals(
		shown,
		[`feed timed out after ${TIMEOUT_MS}ms`],
		"the first failure should end the merge",
	);

	assertEquals(
		fromLse.isOk(),
		true,
		"the other exchange's feed should stay open",
	);
});

Deno.test("with onErr drain, a failed exchange drops out, the ticker runs on, and the feed ends with the failure", () => {
	/** A second quote, from the exchange that stays up. */
	const GLOBEX: Quote = { symbol: "GLBX", cents: 990 };

	// Given: two exchanges' fail-fast feeds merged, draining past a failed arm
	const panics = definePanicRuntime();
	const nyse = channel<Result<Quote, FeedError>>({ panics });
	const lse = channel<Result<Quote, FeedError>>({ panics });
	const shown: string[] = [];
	nyse.receiver
		.failFast()
		.merge({ inputs: [lse.receiver.failFast()], onErr: "drain" })
		.subscribe((signal) => void shown.push(ticker(signal)));
	// {}

	// When: the NYSE feed times out, the LSE sends a quote, then the market
	// closes
	nyse.sender.send(Err({ kind: "timeout", afterMs: TIMEOUT_MS }));
	lse.sender.send(Ok(GLOBEX));
	lse.sender.done();

	// Then: the timeout retired only the NYSE arm; the LSE's quote came
	// through, and once the LSE closed, the feed ended with the timeout
	assertEquals(
		shown,
		["GLBX 9.9", `feed timed out after ${TIMEOUT_MS}ms`],
		"a draining merge should keep the other exchange's feed, then end with the failure",
	);
});
