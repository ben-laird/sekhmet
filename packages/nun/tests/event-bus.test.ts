/**
 * A typed event bus between a page's islands: one channel of an `AppEvent`
 * union. Each island is handed only what it needs. A `Sender` is
 * contravariant, so the bus's `Sender<AppEvent>` would pass as a
 * `Sender<CartEvent>`, but it would still be the bus's own sender, whose
 * `close()` ends the bus; the cart island gets a derived sender instead
 * (`preprocess`, R22), its own lifetime, which can only send cart events.
 * A `Receiver` is covariant and `filter` takes a type guard, so the header
 * island gets a `Receiver<CartEvent>` that hears only cart events, already
 * narrowed. Nobody gets the bus itself.
 *
 * Exercises `@sekhmet/nun`'s `Sender`'s `preprocess`, `Receiver` variance,
 * `filter` with a type guard, and `map`.
 */

import { channel, type Receiver, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** What the cart island says. */
type CartEvent =
	| { readonly kind: "added"; readonly sku: string; readonly qty: number }
	| { readonly kind: "removed"; readonly sku: string };
// {}

/** What the account island says. */
type AccountEvent =
	| { readonly kind: "signedIn"; readonly user: string }
	| { readonly kind: "signedOut" };
// {}

/** Every event on the bus. */
type AppEvent = CartEvent | AccountEvent;

/** The cart island's own sender onto the bus: it ends only itself. */
function cartSender(bus: Sender<AppEvent>): Sender<CartEvent> {
	return bus.preprocess((event: CartEvent): AppEvent => event);
}

/** Whether an event is the cart's. */
function isCartEvent(event: AppEvent): event is CartEvent {
	return event.kind === "added" || event.kind === "removed";
}

/** The cart island: it can send cart events and nothing else. */
function mountCart(bus: Sender<CartEvent>): {
	readonly add: (options: {
		readonly sku: string;
		readonly qty: number;
	}) => void;
	readonly remove: (sku: string) => void;
} {
	return {
		add: ({ sku, qty }) => void bus.send({ kind: "added", sku, qty }),
		remove: (sku) => void bus.send({ kind: "removed", sku }),
	};
}

/** The header island's badge: the number of items in the cart. */
function mountBadge(cart: Receiver<CartEvent>): {
	readonly count: () => number;
} {
	const items = new Map<string, number>();
	cart.subscribe((signal) => {
		signal.inspect((event) => {
			if (event.kind === "added") {
				items.set(event.sku, (items.get(event.sku) ?? 0) + event.qty);
			} else {
				items.delete(event.sku);
			}
		});
	});
	return {
		count: () => [...items.values()].reduce((sum, qty) => sum + qty, 0),
	};
}

Deno.test("each island gets a narrowed view: the cart sends, the badge hears only the cart", () => {
	// Given: one bus, the cart island holding its own Sender<CartEvent>
	// onto it, and the badge holding a filtered Receiver<CartEvent>
	const bus = channel<AppEvent>({ panics: definePanicRuntime() });
	const cart = mountCart(cartSender(bus.sender));
	const badge = mountBadge(bus.receiver.filter(isCartEvent));

	// When: the user signs in, adds two of one item and one of another, then
	// removes the first
	bus.sender.send({ kind: "signedIn", user: "ada" });
	cart.add({ sku: "mug", qty: 2 });
	cart.add({ sku: "tee", qty: 1 });
	cart.remove("mug");

	// Then: the badge counts what is left, untroubled by the sign-in
	assertEquals(badge.count(), 1, "the badge should count the cart only");
});

Deno.test("an analytics island hears everything, in the order it was sent", () => {
	// Given: one bus, the cart island, and an analytics island reading the
	// whole bus as kinds
	const bus = channel<AppEvent>({ panics: definePanicRuntime() });
	const cart = mountCart(cartSender(bus.sender));
	const kinds: string[] = [];
	bus.receiver
		.map((event) => event.kind)
		.subscribe((signal) => signal.inspect((kind) => void kinds.push(kind)));
	// {}

	// When: the user signs in, adds an item, and signs out
	bus.sender.send({ kind: "signedIn", user: "ada" });
	cart.add({ sku: "mug", qty: 1 });
	bus.sender.send({ kind: "signedOut" });

	// Then: analytics heard every event, in order
	assertEquals(
		kinds,
		["signedIn", "added", "signedOut"],
		"analytics should hear the whole bus in order",
	);
});
