/**
 * `signal`: a writable cell. It reads its value with `get` and `peek`,
 * writes with `set` and `update`, and a write of an equal value changes
 * nothing downstream.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { memo } from "./memo.ts";
import { type Realm, realm } from "./realm.ts";
import { signal } from "./signal.ts";

/** A fresh realm whose panics are reported to nobody. */
function quietRealm(): Realm {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return realm({ panics });
}

Deno.test("a signal reads what was last written", () => {
	// Given: a signal holding 1
	const world = quietRealm();
	const count = signal({ realm: world, initial: 1 });

	// When: it is set, then updated from its value
	count.set(5);
	count.update((n) => n * 2);

	// Then: get and peek both read the last write
	assertEquals(count.get(), 10, "get should read the last write");

	assertEquals(count.peek(), 10, "peek should read the last write");
});

Deno.test("a write of an equal value changes nothing downstream", () => {
	// Given: a memo reading a signal, read once
	/** The value written twice. */
	const SAME = 3;

	const world = quietRealm();
	const source = signal({ realm: world, initial: SAME });
	let computes = 0;
	const doubled = memo({
		realm: world,
		compute: () => {
			computes++;
			return source.get() * 2;
		},
	});
	doubled.get();

	// When: the signal is set to the value it holds, and the memo read again
	source.set(SAME);
	doubled.get();

	// Then: the memo never recomputed
	assertEquals(computes, 1, "an equal write should not recompute a reader");
});

Deno.test("a signal's equals decides what counts as a change", () => {
	// Given: a signal of points compared by their coordinates
	type Point = { readonly x: number; readonly y: number };
	const world = quietRealm();
	const at = signal<Point>({
		realm: world,
		initial: { x: 0, y: 0 },
		equals: (a, b) => a.x === b.x && a.y === b.y,
	});
	let computes = 0;
	const label = memo({
		realm: world,
		compute: () => {
			computes++;
			return `${at.get().x},${at.get().y}`;
		},
	});
	label.get();

	// When: an equal point is written, then a different one
	at.set({ x: 0, y: 0 });
	label.get();
	at.set({ x: 1, y: 0 });

	// Then: only the different point recomputed the reader
	assertEquals(label.get(), "1,0", "the reader should see the new point");

	assertEquals(computes, 2, "only the different point should recompute");
});

Deno.test("writing a signal inside a memo's compute panics", () => {
	// Given: a memo whose compute writes a signal
	const world = quietRealm();
	const log = signal({ realm: world, initial: 0 });
	const sneaky = memo({
		realm: world,
		compute: () => {
			log.set(1);
			return 0;
		},
	});

	// When: the memo is read
	const panic = assertThrows(
		() => sneaky.get(),
		Panic,
		undefined,
		"a write inside a compute should panic",
	);

	// Then: the panic carries atum/WriteInMemo, and the write never happened
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/WriteInMemo",
		"the panic should carry atum/WriteInMemo",
	);

	assertEquals(log.get(), 0, "the refused write should not change the signal");
});
