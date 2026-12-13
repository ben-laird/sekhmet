/**
 * Internal: a derived sender's reach, the targets it still writes to, and
 * the census its audience counts over them. An audience describes where
 * the view's sends would go, so a target the view dropped leaves the count,
 * and a view that has ended counts nobody. The package never exports this
 * module.
 *
 * @module
 */

import type { Ending } from "@/src/ending/mini/core.ts";
import type {
	Census,
	GRAPH_KEY,
	Place,
	Unwatch,
	Watcher,
} from "@/src/kernel/nun.ts";
import { count } from "@/src/presence/mini/accessors.ts";
import type { Presence } from "@/src/presence/mini/core.ts";
import { isJoined } from "@/src/presence/mini/predicates.ts";
import { close, type Receiver, subscribe } from "@/src/receiver/mini/core.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import type { Audience } from "./sender.ts";

/**
 * Where a derived sender's sends still go: its live targets, and the
 * census its audience counts, the sum of theirs.
 *
 * - **A dropped target** (one that refused, so it has ended for good)
 *   leaves the sum, and every presence stream hears `Left` with the sum it
 *   leaves, if that is lower.
 * - **Once the view ends,** the census counts nobody: every presence
 *   stream hears a last `Left({ count: 0 })` if its count was above 0, then
 *   ends, and a presence stream asked for later has ended too, as a closed
 *   receiver's does.
 * - **A presence stream also ends** once every live target's has, since
 *   nothing can join any of them any more.
 */
export interface Reach {
	/** The census the view's audience counts: the sum of its live targets'. */
	readonly census: Census;
	/** Drops a target that refused: it leaves the count. */
	readonly drop: (target: number) => void;
	/** Ends the reach as the view ends: it counts nobody from now on. */
	readonly end: () => void;
}

/** One watcher's view of the reach, so the reach can drop and end it. */
interface Watch {
	readonly drop: (target: number) => void;
	readonly end: () => void;
}

/**
 * The reach over the targets' audiences, each target named by its index.
 *
 * @param options The audiences of the targets the view writes to, and
 *   the place its census reports: its origin's, since a derived sender is
 *   no node of its own
 * @returns Its reach, every target live
 */
export function reachOf({
	audiences,
	place,
}: {
	readonly audiences: readonly Audience[];
	readonly place: (key: typeof GRAPH_KEY) => Place;
}): Reach {
	const live = new Map(audiences.entries());
	const watches = new Set<Watch>();
	let ended = false;
	return {
		census: {
			observers: () => {
				let sum = 0;
				for (const audience of live.values()) sum += audience.observers();
				return sum;
			},
			watch: (watcher) => {
				if (ended) {
					watcher.finished();
					return () => {};
				}
				return watchLive({ live, watches, watcher });
			},
			place,
		},
		drop: (target) => {
			if (!live.delete(target)) return;
			for (const watch of [...watches]) watch.drop(target);
		},
		end: () => {
			if (ended) return;
			ended = true;
			live.clear();
			for (const watch of [...watches]) watch.end();
		},
	};
}

/**
 * Watches every live target's presence, summing their counts for
 * `watcher`, and registers the watch so the reach can drop and end it.
 */
function watchLive({
	live,
	watches,
	watcher,
}: {
	readonly live: ReadonlyMap<number, Audience>;
	readonly watches: Set<Watch>;
	readonly watcher: Watcher;
}): Unwatch {
	const counts = new Map<number, number>();
	const streams = new Map<number, Receiver<Presence, Ending>>();
	for (const [target, audience] of live) {
		counts.set(target, audience.observers());
		streams.set(target, audience.presence());
	}
	let watching = true;
	const sum = (): number => {
		let total = 0;
		for (const each of counts.values()) total += each;
		return total;
	};
	const stop = (): void => {
		watching = false;
		watches.delete(watch);
		for (const stream of streams.values()) close(stream);
		streams.clear();
	};
	const finishIfSilent = (): void => {
		if (!watching || streams.size > 0) return;
		stop();
		watcher.finished();
	};
	const watch: Watch = {
		drop: (target) => {
			if (!watching) return;
			const before = sum();
			const stream = streams.get(target);
			streams.delete(target);
			counts.delete(target);
			if (stream !== undefined) close(stream);
			const after = sum();
			if (after < before) watcher.left(after);
			finishIfSilent();
		},
		end: () => {
			if (!watching) return;
			const before = sum();
			stop();
			if (before > 0) watcher.left(0);
			watcher.finished();
		},
	};
	watches.add(watch);
	for (const [target, stream] of [...streams]) {
		if (!watching) break;
		let greeted = false;
		subscribe(stream, (signal) => {
			if (!watching || streams.get(target) !== stream) return;
			if (!isNext(signal)) {
				streams.delete(target);
				finishIfSilent();
				return;
			}
			const presence = unwrap(signal);
			counts.set(target, count(presence));
			// Each stream greets with where it stands, which the sum already holds
			if (!greeted) {
				greeted = true;
				return;
			}
			if (isJoined(presence)) watcher.joined(sum());
			else watcher.left(sum());
		});
	}
	finishIfSilent();
	return () => {
		if (watching) stop();
	};
}
