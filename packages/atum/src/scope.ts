/**
 * Scoping work in a realm: `root` (an owner for effects), `batch` (one
 * flush for many writes) and `untrack` (reads that subscribe to nothing).
 *
 * @module
 */

import { Ok } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import { transact } from "@sekhmet/seshat";
import { type Realm, stateOf, within } from "./realm.ts";

/** What `root` hands back: what its run returned, and the root's lifetime. */
export interface Root<T> {
	/** What the run returned. */
	readonly value: T;
	/** The root's lifetime: end it to dispose every effect made in it. */
	readonly lifetime: Lifetime;
}

/**
 * Runs `run` as the owner of the effects it makes, untracked: a new root
 * lifetime that owns no parent, and that disposes them all when it ends.
 *
 * @template T What `run` returns
 * @param options The realm, and the work to run
 * @returns What `run` returned, and the root's lifetime
 *
 * @example
 * ```ts
 * import { effect, realm, root, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const count = signal({ realm: world, initial: 0 });
 * const seen: number[] = [];
 * const { lifetime } = root({
 * 	realm: world,
 * 	run: () => effect({ realm: world, run: () => void seen.push(count.reader.get()) }),
 * });
 *
 * lifetime.end();
 * count.writer.set(1);
 * assertEquals(seen, [0], "a disposed effect should not run again");
 * ```
 */
export function root<T>({
	realm,
	run,
}: {
	readonly realm: Realm;
	readonly run: (lifetime: Lifetime) => T;
}): Root<T> {
	const state = stateOf(realm);
	const lifetime: Lifetime = new Lifetime({
		value: undefined,
		panics: state.panics,
	});
	const value = within({
		state,
		frame: {
			run: undefined,
			owner: lifetime,
			ownerWork: undefined,
			inMemo: state.frame.inMemo,
		},
		run: () => run(lifetime),
	});
	return { value, lifetime };
}

/**
 * Runs `run` as one transaction on the realm's context: the writes inside
 * it mark their readers at once, so a read inside sees them, but effects
 * wait until the outermost transaction commits, and each runs once. If
 * `run` throws, every write it made is rolled back, no effect runs for
 * them, and the throw reaches the caller. Inside another transaction on
 * the same context, a `batch` is a savepoint: its throw rolls back only
 * its own writes.
 *
 * A `batch` can't abort without throwing. To abort with a value, call
 * `@sekhmet/seshat`'s `transact` on `realm.transactions()`, whose body
 * returns `Err` to roll back.
 *
 * @template T What `run` returns
 * @param options The realm, and the work to run
 * @returns What `run` returned
 *
 * @example
 * ```ts
 * import { batch, effect, realm, root, signal } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const first = signal({ realm: world, initial: "Ada" });
 * const last = signal({ realm: world, initial: "Lovelace" });
 * const names: string[] = [];
 * root({
 * 	realm: world,
 * 	run: () => {
 * 		effect({ realm: world, run: () => void names.push(`${first.reader.get()} ${last.reader.get()}`) });
 * 	},
 * });
 *
 * batch({
 * 	realm: world,
 * 	run: () => {
 * 		first.writer.set("Grace");
 * 		last.writer.set("Hopper");
 * 	},
 * });
 * assertEquals(names, ["Ada Lovelace", "Grace Hopper"]);
 * ```
 */
export function batch<T>({
	realm,
	run,
}: {
	readonly realm: Realm;
	readonly run: () => T;
}): T {
	return transact({
		context: stateOf(realm).transactions,
		run: () => Ok(run()),
	}).expect("a batch's body returns no Err: it aborts only by throwing");
}

/**
 * Runs `read` without tracking: the signals and memos it reads don't
 * become sources of the computation running now.
 *
 * @template T What `read` returns
 * @param options The realm, and the reads
 * @returns What `read` returned
 *
 * @example
 * ```ts
 * import { effect, realm, root, signal, untrack } from "@sekhmet/atum";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assertEquals } from "@std/assert";
 *
 * const world = realm({ panics: definePanicRuntime() });
 * const query = signal({ realm: world, initial: "a" });
 * const page = signal({ realm: world, initial: 1 });
 * const fetched: string[] = [];
 * root({
 * 	realm: world,
 * 	run: () => {
 * 		effect({
 * 			realm: world,
 * 			run: () => {
 * 				const at = untrack({ realm: world, read: () => page.reader.get() });
 * 				fetched.push(`${query.reader.get()}@${at}`);
 * 			},
 * 		});
 * 	},
 * });
 *
 * page.writer.set(2);
 * assertEquals(fetched, ["a@1"], "an untracked read should not re-run the effect");
 * ```
 */
export function untrack<T>({
	realm,
	read,
}: {
	readonly realm: Realm;
	readonly read: () => T;
}): T {
	const state = stateOf(realm);
	return within({
		state,
		frame: { ...state.frame, run: undefined },
		run: read,
	});
}
