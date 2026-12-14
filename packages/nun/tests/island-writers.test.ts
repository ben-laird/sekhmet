/**
 * Islands that write onto the app's bus: the app owns one channel of
 * `AppEvent`s, and each island gets a narrower sender of its own events
 * through `preprocess`, which tags them for the bus. An island can end its
 * own view, but not the bus, which goes on for every other writer. The
 * bus's events then fan out to a log and a metrics sink with `fanOut`,
 * which keeps writing to the log once the metrics sink has gone.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `Sender`'s `preprocess`, `filter`
 * and `fanOut`, and the refusals a `send` returns.
 */

import * as core from "@sekhmet/enum/core/mini";
import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import { Closed, Done } from "@sekhmet/nun/ending";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** What the cart island says. */
interface CartEvent {
	readonly added: string;
}

/** What the search island says. */
interface SearchEvent {
	readonly query: string;
}

/** Every event on the app's bus, tagged with the island that sent it. */
type AppEvent =
	| { readonly island: "cart"; readonly event: CartEvent }
	| { readonly island: "search"; readonly event: SearchEvent };
// {}

/** A SKU the shopper adds. */
const LAMP = "sku-lamp";

/** Another SKU the shopper adds. */
const RUG = "sku-rug";

/** What the shopper searches for. */
const QUERY = "lamps";

/** Mounts the cart island: a sender of its own events onto the bus. */
function mountCart(bus: Sender<AppEvent>): Sender<CartEvent> {
	return bus.preprocess((event: CartEvent): AppEvent => {
		return { island: "cart", event };
	});
}

/** Mounts the search island, which sends only non-empty queries. */
function mountSearch(bus: Sender<AppEvent>): Sender<SearchEvent> {
	return bus
		.preprocess((event: SearchEvent): AppEvent => ({ island: "search", event }))
		.filter(({ query }) => query.length > 0);
	// {}
}

/** Records the bus as lines: each event, and how the bus ended. */
function busLog(receiver: Receiver<AppEvent>): string[] {
	const log: string[] = [];
	receiver.subscribe((signal) => {
		log.push(
			core.match(signal)({
				Next: ({ island, event }) => {
					return `${island}: ${JSON.stringify(event)}`;
				},
				Ended: (outcome) => {
					if (outcome.isPanicked()) return "bus panicked";
					return core.match(outcome.unwrap())({
						Done: () => "bus done",
						Closed: ({ by }) => `bus closed by ${by}`,
					});
				},
			}),
		);
	});
	return log;
}

Deno.test("an island writes onto the bus, can't end it, and ends its own view", () => {
	// Given: the app's bus, a log of it, and two islands writing onto it
	const bus = channel<AppEvent>({ panics: definePanicRuntime() });
	const log = busLog(bus.receiver);
	const cart = mountCart(bus.sender);
	const search = mountSearch(bus.sender);

	// When: the cart adds the lamp, then unmounts by finishing and closing
	// its view, and the search island goes on
	cart.send({ added: LAMP });
	const finished = cart.done();
	cart.close();
	const afterUnmount = cart.send({ added: RUG });
	const skipped = search.send({ query: "" });
	search.send({ query: QUERY });

	// Then: the bus heard both islands and never ended; the cart's late add
	// was refused with its own Done, and the empty query was taken and dropped
	assertEquals(finished.isOk(), true, "the cart's done should end its view");

	assertEquals(
		afterUnmount.unwrapErr(),
		Done(),
		"an unmounted island's send should be refused with its own Done",
	);

	assertEquals(skipped.isOk(), true, "a dropped query should still be Ok");

	assertEquals(
		log,
		[
			`cart: ${JSON.stringify({ added: LAMP })}`,
			`search: ${JSON.stringify({ query: QUERY })}`,
		],
		"the bus should hear both islands, and no end",
	);
});

Deno.test("only the app ends the bus, and every island hears how", () => {
	// Given: the bus and an island writing onto it
	const bus = channel<AppEvent>({ panics: definePanicRuntime() });
	const log = busLog(bus.receiver);
	const cart = mountCart(bus.sender);

	// When: the app closes the bus, and the island sends
	bus.sender.close();
	const refused = cart.send({ added: LAMP });

	// Then: the island is refused with how the bus ended
	assertEquals(
		refused.unwrapErr(),
		Closed({ by: "sender" }),
		"the island should hear that the app closed the bus",
	);

	assertEquals(log, ["bus closed by sender"], "the bus should end once");
});

Deno.test("the bus fans out to a log and metrics, and keeps logging once metrics goes", () => {
	// Given: a log and a metrics sink, and the bus's events fanned out to them
	const panics = definePanicRuntime();
	const logSink = channel<AppEvent>({ panics });
	const metricsSink = channel<AppEvent>({ panics });
	const logged = busLog(logSink.receiver);
	const metered = busLog(metricsSink.receiver);
	const out = logSink.sender.fanOut([metricsSink.sender]);
	const cart = mountCart(out);

	// When: the cart adds the lamp, metrics shuts down, and the cart adds the rug
	cart.send({ added: LAMP });
	metricsSink.receiver.close();
	const stillLogged = cart.send({ added: RUG });

	// Then: the log heard both, metrics only the lamp, and the send was Ok
	assertEquals(stillLogged.isOk(), true, "a send the log took should be Ok");

	assertEquals(
		logged,
		[
			`cart: ${JSON.stringify({ added: LAMP })}`,
			`cart: ${JSON.stringify({ added: RUG })}`,
		],
		"the log should hear both adds",
	);

	assertEquals(
		metered,
		[`cart: ${JSON.stringify({ added: LAMP })}`, "bus closed by receiver"],
		"metrics should hear the lamp, then its own close",
	);
});
