/**
 * Internal: how an observer becomes a subscription. `subscribe` and the
 * combinators share it; the package never exports this module.
 *
 * @module
 */

import { isolate } from "@sekhmet/enum/core/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	isPanicked as threw,
	unwrapPanicked as thrown,
} from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Detach, Observer } from "@/src/kernel/nun.ts";
import { Panicked } from "@/src/signal/mini/core.ts";
import { isTerminal } from "@/src/signal/mini/predicates.ts";
import {
	Active,
	Ended,
	type SubscriptionStatus,
	Unsubscribed,
} from "@/src/status/mini/core.ts";
import { Subscription } from "@/src/subscription/subscription.ts";

/**
 * Subscribes `observer` through `observe`. The subscription ends, before
 * the observer hears it, on a terminal (`Ended(terminal)`); it ends with
 * `Ended(Panicked(payload))` when the observer throws, which `catchUnwind`
 * reports and `onPanic` then hears; and it ends with `Unsubscribed()` when
 * closed.
 * Once ended, it hears nothing more.
 *
 * @param options Where to attach, the observer, the panic runtime, and what
 *   hears a panic
 * @returns The subscription
 */
export function attach<T, E>({
	observe,
	observer,
	panics,
	onPanic,
}: {
	readonly observe: (observer: Observer<T, E>) => Detach;
	readonly observer: Observer<T, E>;
	readonly panics: PanicBoundary;
	readonly onPanic?: (payload: unknown) => void;
}): Subscription<E> {
	const lifetime = new Lifetime<undefined, SubscriptionStatus<unknown>>({
		value: undefined,
		panics,
		disposeCause: Unsubscribed(),
	});
	let ending: SubscriptionStatus<E> | undefined;
	const alive = (): boolean => isolate(lifetime.phase(), "Alive");
	const end = (status: SubscriptionStatus<E>): void => {
		if (alive()) {
			ending = status;
			lifetime.end(status);
		}
	};
	const detach = observe((signal) => {
		if (!alive()) {
			return;
		}
		if (isTerminal(signal)) {
			end(Ended(signal));
		}
		// An observer returns nothing, so its boundary settles before it returns
		const heard = expectReady(
			poll(
				panics.catchUnwind(() => {
					observer(signal);
				}),
			),
			"an observer runs synchronously",
		);
		if (threw(heard)) {
			const payload = thrown(heard);
			end(Ended(Panicked(payload)));
			onPanic?.(payload);
		}
	});
	lifetime.defer(() => {
		detach();
	});
	return new Subscription<E>({
		lifetime,
		status: () => {
			if (alive()) {
				return Active();
			}
			return ending ?? Unsubscribed();
		},
	});
}
