/**
 * Tying streams to a page's lifetime. Every sender, receiver and
 * subscription is its own `@sekhmet/lifetime` `Lifetime`, owned by
 * nothing, so a page adopts the ones it owns into its own lifetime, and
 * navigating away ends them all, in reverse order of adoption. A view or a
 * subscription takes no cause (`fromParent: () => undefined`): each view
 * ends with its own closer, fixed when it was built, so an adopting parent
 * can't forge who closed it.
 *
 * Exercises `@sekhmet/nun` with `@sekhmet/lifetime`'s `adopt`, and a
 * producer on a `VirtualScheduler` that stops when its send is refused.
 */

import { Lifetime } from "@sekhmet/lifetime";
import {
	channel,
	type Receiver,
	type Scheduler,
	type Sender,
	type Subscription,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** Why a page ended. */
type PageEnd = "navigated" | "reloaded";

/** A toast the notifications island shows. */
interface Toast {
	readonly text: string;
}

/** A toast every scenario shows. */
const SAVED: Toast = { text: "saved" };

/** How often the clock island ticks, in ms. */
const TICK = 1000;

/** Opens a page: a lifetime that ends when the user leaves it. */
function openPage(): {
	readonly page: Lifetime<undefined, PageEnd>;
	readonly panics: PanicRuntime;
} {
	const panics = definePanicRuntime();
	return {
		page: new Lifetime<undefined, PageEnd>({ value: undefined, panics }),
		panics,
	};
}

/** Mounts a toast list that records each signal it hears, by kind. */
function mountToastList(toasts: Receiver<Toast>): {
	readonly shown: string[];
	readonly subscription: Subscription;
} {
	const shown: string[] = [];
	const subscription = toasts.subscribe((signal) => {
		if (signal.isNext()) {
			shown.push(signal.unwrap().text);
		} else if (signal.unwrapEnded().isOkAnd((end) => end.isClosed())) {
			shown.push("(closed)");
		}
	});
	return { shown, subscription };
}

/**
 * Mounts a clock island that sends the time every tick, for as long as its
 * sends are taken, and counts how many ticks it ran.
 */
function mountClock({
	clock,
	scheduler,
}: {
	readonly clock: Sender<number>;
	readonly scheduler: Scheduler;
}): { readonly ticks: () => number } {
	let ticks = 0;
	const tick = (): void => {
		ticks += 1;
		if (clock.send(scheduler.now()).isOk()) {
			scheduler.schedule({ work: tick, delay: TICK });
		}
	};
	scheduler.schedule({ work: tick, delay: TICK });
	return { ticks: () => ticks };
}

Deno.test("leaving the page closes the sender it owns, and its listeners hear why", () => {
	// Given: a page that owns the notifications island's sender, and a toast
	// list subscribed to its receiver
	const { page, panics } = openPage();
	const toasts = channel<Toast>({ panics });
	page.adopt({
		child: toasts.sender.lifetime(),
		fromParent: () => undefined,
	});
	const list = mountToastList(toasts.receiver);

	// When: a toast is shown, then the user navigates away
	toasts.sender.send(SAVED);
	page.end("navigated");

	// Then: the list showed the toast, then heard the sender's close: the
	// sender ends with its own closer, whatever ended the page
	assertEquals(
		list.shown,
		["saved", "(closed)"],
		"the list should hear the toast, then the close",
	);

	assertEquals(
		list.subscription.status().isEnded(),
		true,
		"the list's subscription should have ended with the stream",
	);
});

Deno.test("a page that owns a subscription too unsubscribes it first, so it never hears the close", () => {
	// Given: a page that adopts the sender, then the toast list's
	// subscription (the last adopted ends first)
	const { page, panics } = openPage();
	const toasts = channel<Toast>({ panics });
	page.adopt({
		child: toasts.sender.lifetime(),
		fromParent: () => undefined,
	});
	const list = mountToastList(toasts.receiver);
	page.adopt({
		child: list.subscription.lifetime(),
		fromParent: () => undefined,
	});

	// When: the user navigates away
	page.end("navigated");

	// Then: the subscription was let go before the sender closed: the list
	// heard nothing, and reads as unsubscribed, not ended
	assertEquals(list.shown, [], "the list should hear nothing");

	assertEquals(
		list.subscription.status().isUnsubscribed(),
		true,
		"the list's subscription should read as unsubscribed",
	);
});

Deno.test("a producer stops itself once the page closes the receiver it feeds", () => {
	// Given: a page that owns a clock's receiver, and a clock island ticking
	// into it on virtual time
	const { page, panics } = openPage();
	const scheduler = new VirtualScheduler();
	const clock = channel<number>({ panics });
	page.adopt({
		child: clock.receiver.lifetime(),
		fromParent: () => undefined,
	});
	const island = mountClock({ clock: clock.sender, scheduler });
	const heard: number[] = [];
	clock.receiver.subscribe((signal) => {
		if (signal.isNext()) {
			heard.push(signal.unwrap());
		}
	});

	// When: the user navigates away just after the third tick, and the
	// timeline plays to its end
	scheduler.schedule({
		work: () => void page.end("navigated"),
		delay: 3 * TICK + 1,
	});
	scheduler.run();

	// Then: three ticks were heard; the fourth was refused, so the clock
	// scheduled no fifth, and the timeline ran out by itself
	assertEquals(heard, [1000, 2000, 3000], "the page should hear three ticks");

	assertEquals(island.ticks(), 4, "the clock should stop at its first refusal");
});
