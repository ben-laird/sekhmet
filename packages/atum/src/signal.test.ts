/**
 * `signal`: a writable cell, handed out as a reader and a writer. The
 * reader reads with `get` and `peek`, the writer writes with `set` and
 * `update`, and a write of an equal value changes nothing downstream. The
 * reader is covariant and the writer contravariant, as nun's receiver and
 * sender are.
 */

import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals, assertThrows } from "@std/assert";
import { memo } from "./memo.ts";
import { type Realm, realm } from "./realm.ts";
import { type SignalReader, type SignalWriter, signal } from "./signal.ts";

/** A fresh realm whose panics are reported to nobody. */
function quietRealm(): Realm {
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	return realm({ panics });
}

/** Any animal. */
interface Animal {
	readonly name: string;
}

/** An animal that purrs: a narrower type than {@linkcode Animal}. */
interface Cat extends Animal {
	readonly purrs: true;
}

/** The cat each variance test starts with. */
const TOM: Cat = { name: "Tom", purrs: true };

Deno.test("a signal reads what was last written", () => {
	// Given: a signal holding 1
	const world = quietRealm();
	const count = signal({ realm: world, initial: 1 });

	// When: it is set, then updated from its value
	count.writer.set(5);
	count.writer.update((n) => n * 2);

	// Then: get and peek both read the last write
	assertEquals(count.reader.get(), 10, "get should read the last write");

	assertEquals(count.reader.peek(), 10, "peek should read the last write");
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
			return source.reader.get() * 2;
		},
	});
	doubled.get();

	// When: the signal is set to the value it holds, and the memo read again
	source.writer.set(SAME);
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
			return `${at.reader.get().x},${at.reader.get().y}`;
		},
	});
	label.get();

	// When: an equal point is written, then a different one
	at.writer.set({ x: 0, y: 0 });
	label.get();
	at.writer.set({ x: 1, y: 0 });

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
			log.writer.set(1);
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

	assertEquals(
		log.reader.get(),
		0,
		"the refused write should not change the signal",
	);
});

Deno.test("a signal hands out its reader and writer separately", () => {
	// Given: a signal's two halves, each given to different code
	/** The value the writer's holder writes. */
	const NEXT = 2;

	const { reader, writer } = signal({ realm: quietRealm(), initial: 1 });
	const watch = (seen: SignalReader<number>): number => seen.get();
	const bump = (target: SignalWriter<number>): void => target.set(NEXT);

	// When: the writer's holder writes
	bump(writer);

	// Then: the reader's holder reads the write
	assertEquals(watch(reader), NEXT, "the reader should see the writer's write");
});

Deno.test("a memo hands out a reader", () => {
	// Given: a memo over a signal
	/** The signal's value; the memo squares it. */
	const WIDTH = 3;

	const world = quietRealm();
	const width = signal({ realm: world, initial: WIDTH });
	const area = memo({ realm: world, compute: () => width.reader.get() ** 2 });

	// When: it is held as a reader, as a signal's reader is
	const readers: readonly SignalReader<number>[] = [width.reader, area];

	// Then: both read alike
	assertEquals(
		readers.map((reader) => reader.peek()),
		[WIDTH, WIDTH ** 2],
		"a memo and a signal's reader should both read",
	);
});

Deno.test("a SignalReader is covariant in its value type", () => {
	// Given: a reader of cats
	const { reader } = signal<Cat>({ realm: quietRealm(), initial: TOM });

	// When: it is widened, and a wide one narrowed (never run)
	const wide: SignalReader<Animal> = reader;
	const misuse = (): void => {
		// @ts-expect-error: narrowing a reader's value type is rejected
		const _narrow: SignalReader<Cat> = wide;
	};

	// Then: the widened reader still reads the cat
	assertEquals(wide.get().name, TOM.name, "the widened reader should read");

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a SignalWriter is contravariant in what it accepts", () => {
	// Given: a writer of animals, and one of cats
	/** What the narrowed writer's update names the cat. */
	const HEIR = "Tom II";

	const animals = signal<Animal>({ realm: quietRealm(), initial: TOM });
	const cats = signal<Cat>({ realm: quietRealm(), initial: TOM });

	// When: the animals' writer is narrowed to accept cats, its update still
	// seeing animals, and a writer misassigned (never run)
	const narrow: SignalWriter<Cat, Animal> = animals.writer;
	const misuse = (): void => {
		// @ts-expect-error: widening a writer's accepted type is rejected
		const _wide: SignalWriter<Animal> = cats.writer;
		// @ts-expect-error: its update would hand a cat-only step an animal
		const _blind: SignalWriter<Cat> = animals.writer;
	};
	narrow.update((previous) => ({ ...TOM, name: `${previous.name} II` }));

	// Then: the narrowed writer still writes
	assertEquals(
		animals.reader.get().name,
		HEIR,
		"the narrowed writer should write",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a signal's pair, reader, writer and meta are frozen", () => {
	// Given: a signal and a memo over it
	const world = quietRealm();
	const pair = signal({ realm: world, initial: 1 });
	const doubled = memo({ realm: world, compute: () => pair.reader.get() * 2 });

	// When: a holder tries to swap the reader's get for everyone
	const swapped = Reflect.set(pair.reader, "get", () => 0);

	// Then: every object handed out is frozen, and the swap is refused
	for (const handed of [
		pair,
		pair.reader,
		pair.writer,
		pair.reader.meta,
		doubled,
		doubled.meta,
	]) {
		assertEquals(
			Object.isFrozen(handed),
			true,
			"every object a signal or memo hands out should be frozen",
		);
	}

	assertEquals(swapped, false, "the swap should be refused");

	assertEquals(pair.reader.get(), 1, "a refused swap should change nothing");
});
