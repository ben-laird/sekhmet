/**
 * Internal: how an observer becomes a subscription, for `subscribe`; the
 * package never exports this module.
 *
 * @module
 */

import { assertEliminated, isolate } from "@sekhmet/enum/core/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	Panicked,
	isPanicked as threw,
	unwrapPanicked as thrown,
} from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Detach, Feed, Link } from "@/src/kernel/nun.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { unwrapEnded } from "@/src/signal/mini/unwrap.ts";
import {
	Active,
	Ended,
	type SubscriptionStatus,
	Unsubscribed,
} from "@/src/status/mini/core.ts";
import { Subscription } from "@/src/subscription/mini/subscription.ts";

/**
 * Subscribes `observer` through `observe`. The subscription ends, before
 * the observer hears it, on the stream's end (`Ended(outcome)`); it ends
 * with `Ended(Panicked(payload))` when the observer throws, which
 * `catchUnwind` reports; and it ends with `Unsubscribed()` when closed.
 * Once ended, it hears nothing more. Its `ended` dispatches the final
 * status as its lifetime starts ending, before the lifetime's cleanups
 * (the detach among them), so before the observer hears an `Ended` signal
 * and before the node's watchers hear it leave.
 *
 * The subscription exists before `observe` runs, so the observer can be
 * handed it even for the end an already-ended node delivers during
 * `observe`.
 *
 * @param options Where to attach, the observer, the panic runtime, and
 *   the node the observer feeds, for an operator's edge
 * @returns The subscription, the one its observer is handed
 */
export function attach<T, R>({
	observe,
	observer,
	panics,
	into,
}: {
	readonly observe: (link: Link<T, R>) => Detach;
	readonly observer: (
		signal: Signal<T, R>,
		subscription: Subscription<R>,
	) => void;
	readonly panics: PanicBoundary;
	/** The node the observer feeds, for an operator's edge; none for a subscription. */
	readonly into?: Feed | undefined;
}): Subscription<R> {
	const lifetime = new Lifetime({ value: undefined, panics });
	let ending: SubscriptionStatus<R> | undefined;
	const alive = (): boolean => isolate(lifetime.phase(), "Alive");
	const end = (status: SubscriptionStatus<R>): void => {
		if (alive()) {
			ending = status;
			lifetime.end();
		}
	};
	const status = (): SubscriptionStatus<R> => {
		if (alive()) {
			return Active();
		}
		return ending ?? Unsubscribed();
	};
	const subscription = new Subscription<R>({
		lifetime,
		status,
		ended: lifetime.ending.map(() => {
			const final = status();
			assertEliminated(
				final,
				"Active",
				"an ending subscription should not be Active",
			);
			return final;
		}),
	});
	const detach = observe({
		into,
		observer: (signal) => {
			if (!alive()) {
				return;
			}
			if (isEnded(signal)) {
				end(Ended(unwrapEnded(signal)));
			}
			// An observer returns nothing, so its boundary settles before it returns
			const heard = expectReady(
				poll(
					panics.catchUnwind(() => {
						observer(signal, subscription);
					}),
				),
				"an observer runs synchronously",
			);
			if (threw(heard)) {
				end(Ended(Panicked<R>(thrown(heard))));
			}
		},
	});
	// An end heard during `observe` ended the lifetime already: a cleanup
	// deferred on an ended lifetime runs at once, so it detaches then
	lifetime.defer(() => {
		detach();
	});
	return subscription;
}
