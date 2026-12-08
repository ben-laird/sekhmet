/**
 * Islands on one page: a cart, a wishlist and a newsletter form each own a
 * sender, and an analytics beacon hears all three through one merged,
 * stamped receiver. Each island speaks its own event type; the beacon maps
 * them into one `PageEvent` union before merging, so a single synchronous
 * listener matches every signal exhaustively.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `map`, `merge`, `let` and `stamp`,
 * and `Signal` matched with `@sekhmet/enum`'s `match`.
 */

import { match } from "@sekhmet/enum/core/mini";
import {
	type Channel,
	channel,
	type Envelope,
	type Receiver,
	type Signal,
	stamp,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { unreachable } from "@sekhmet/workflow/unreachable";
import { assertEquals } from "@std/assert";

/** What the cart island says. */
type CartEvent =
	| { readonly kind: "added"; readonly sku: string }
	| { readonly kind: "removed"; readonly sku: string };
// {}

/** What the wishlist island says: the SKU starred. */
interface Starred {
	readonly sku: string;
}

/** What the newsletter island says: an email signed up. */
interface SignedUp {
	readonly email: string;
}

/** Every island's events, as the analytics beacon sees them. */
type PageEvent =
	| { readonly island: "cart"; readonly event: CartEvent }
	| { readonly island: "wishlist"; readonly event: Starred }
	| { readonly island: "newsletter"; readonly event: SignedUp };
// {}

/** A SKU every scenario shops for. */
const LAMP = "sku-lamp";

/** Another SKU every scenario shops for. */
const RUG = "sku-rug";

/** The page's three islands, each its own channel, on one panic runtime. */
function mountIslands(): {
	readonly cart: Channel<CartEvent>;
	readonly wishlist: Channel<Starred>;
	readonly newsletter: Channel<SignedUp>;
} {
	const panics = definePanicRuntime();
	return {
		cart: channel<CartEvent>({ panics }),
		wishlist: channel<Starred>({ panics }),
		newsletter: channel<SignedUp>({ panics }),
	};
}

/** Tags each island's events with the island, merges them, and stamps them. */
function beaconFeed({
	cart,
	wishlist,
	newsletter,
	scheduler,
}: {
	readonly cart: Receiver<CartEvent>;
	readonly wishlist: Receiver<Starred>;
	readonly newsletter: Receiver<SignedUp>;
	readonly scheduler: VirtualScheduler;
}): Receiver<Envelope<PageEvent>> {
	return cart
		.map((event): PageEvent => ({ island: "cart", event }))
		.merge(
			wishlist.map((event): PageEvent => ({ island: "wishlist", event })),
			newsletter.map((event): PageEvent => ({ island: "newsletter", event })),
		)
		.let(stamp({ scheduler }));
	// {}
}

/** How the beacon logs one signal of its feed. */
function describe(signal: Signal<Envelope<PageEvent>>): string {
	return match(signal)({
		Next: ({ seq, time, payload }) => {
			return `#${seq} @${time} ${payload.island}: ${JSON.stringify(payload.event)}`;
		},
		Done: () => "page done",
		Failed: (error) => unreachable({ value: error }),
		Closed: ({ by }) => `page closed by ${by}`,
		Panicked: () => "a bug in an island",
	});
}

Deno.test("the beacon hears every island in arrival order, numbered and timed", () => {
	// Given: three islands, a beacon logging their merged feed, and a
	// shopper who stars the rug, adds the lamp, signs up, then removes it
	const scheduler = new VirtualScheduler();
	const { cart, wishlist, newsletter } = mountIslands();
	const feed = beaconFeed({
		cart: cart.receiver,
		wishlist: wishlist.receiver,
		newsletter: newsletter.receiver,
		scheduler,
	});
	const log: string[] = [];
	feed.subscribe((signal) => void log.push(describe(signal)));
	scheduler.schedule({
		work: () => void wishlist.sender.send({ sku: RUG }),
		delay: 10,
	});
	scheduler.schedule({
		work: () => void cart.sender.send({ kind: "added", sku: LAMP }),
		delay: 25,
	});
	scheduler.schedule({
		work: () => void newsletter.sender.send({ email: "a@example.com" }),
		delay: 40,
	});
	scheduler.schedule({
		work: () => void cart.sender.send({ kind: "removed", sku: LAMP }),
		delay: 55,
	});

	// When: the session plays
	scheduler.run();

	// Then: one sequence spans all three islands, in the order they spoke
	assertEquals(
		log,
		[
			`#0 @10 wishlist: {"sku":"${RUG}"}`,
			`#1 @25 cart: {"kind":"added","sku":"${LAMP}"}`,
			'#2 @40 newsletter: {"email":"a@example.com"}',
			`#3 @55 cart: {"kind":"removed","sku":"${LAMP}"}`,
		],
		"the merged feed should interleave the islands by arrival",
	);
});

Deno.test("an island that unmounts retires its arm; the feed ends with the last one", () => {
	// Given: three islands and a beacon logging their merged feed
	const scheduler = new VirtualScheduler();
	const { cart, wishlist, newsletter } = mountIslands();
	const feed = beaconFeed({
		cart: cart.receiver,
		wishlist: wishlist.receiver,
		newsletter: newsletter.receiver,
		scheduler,
	});
	const log: string[] = [];
	feed.subscribe((signal) => void log.push(describe(signal)));

	// When: the newsletter island finishes and the wishlist unmounts, then
	// the cart still speaks, and finally unmounts too
	newsletter.sender.done();
	wishlist.sender.close();
	cart.sender.send({ kind: "added", sku: RUG });
	cart.sender.close();

	// Then: the first two endings only retired their arms; the feed ended
	// with the last arm's own terminal, its closer intact
	assertEquals(
		log,
		[`#0 @0 cart: {"kind":"added","sku":"${RUG}"}`, "page closed by sender"],
		"only the last arm's terminal should end the merged feed",
	);
});

Deno.test("the beacon closing its feed leaves the islands and their other listeners alone", () => {
	// Given: three islands, a beacon feed, and the cart's own badge
	// listening to the cart directly
	const scheduler = new VirtualScheduler();
	const { cart, wishlist, newsletter } = mountIslands();
	const feed = beaconFeed({
		cart: cart.receiver,
		wishlist: wishlist.receiver,
		newsletter: newsletter.receiver,
		scheduler,
	});
	const log: string[] = [];
	feed.subscribe((signal) => void log.push(describe(signal)));
	let badge = 0;
	cart.receiver.subscribe((signal) => {
		if (signal.isNextAnd((event) => event.kind === "added")) {
			badge += 1;
		}
	});

	// When: the beacon shuts its feed down, then the shopper adds the lamp
	feed.close();
	const sent = cart.sender.send({ kind: "added", sku: LAMP });

	// Then: the beacon heard its own close and nothing after; the cart still
	// took the event, and its badge counted it
	assertEquals(
		log,
		["page closed by receiver"],
		"the feed's listener should hear only the close",
	);

	assertEquals(sent.isOk(), true, "the cart's sender should still be open");

	assertEquals(badge, 1, "the cart's other listener should still hear it");
});
