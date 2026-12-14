/**
 * The diamond, twice. One source `s` feeds two derived values, `a = s × 10`
 * and `b = s × 100`, and a consumer logs the pair. Built from nun streams
 * alone, the consumer glitches: nun delivers depth-first, so when `s`
 * becomes 2 it hears `a`'s new value before `b`'s and logs `20,100`, a pair
 * that never existed. Built with atum, the same graph logs each pair once,
 * consistent: nun carries only change marks, and the effect pulls both
 * values once every mark has landed.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `map` and `subscribe`, and
 * `@sekhmet/atum`'s `realm`, `signal`, `memo`, `effect` and `root`.
 */

import { effect, memo, realm, root, signal } from "@sekhmet/atum";
import { channel } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The source's first value. */
const FIRST = 1;

/** The value the source changes to. */
const SECOND = 2;

Deno.test("a nun-only diamond shows its consumer a half-updated pair", () => {
	// Given: s mapped twice, and a consumer logging the latest of each arm
	const s = channel<number>({ panics: definePanicRuntime() });
	const a = s.receiver.map((n) => n * 10);
	const b = s.receiver.map((n) => n * 100);
	const latest = { a: 0, b: 0 };
	const pairs: string[] = [];
	const log = (): void => void pairs.push(`${latest.a},${latest.b}`);
	a.subscribe((signal) => {
		signal.inspect((value) => {
			latest.a = value;
			log();
		});
	});
	b.subscribe((signal) => {
		signal.inspect((value) => {
			latest.b = value;
			log();
		});
	});

	// When: s sends its first value, then its second
	s.sender.send(FIRST);
	s.sender.send(SECOND);

	// Then: each send reached the consumer twice, once half-updated
	assertEquals(
		pairs,
		["10,0", "10,100", "20,100", "20,200"],
		"a push-only diamond should glitch through 20,100",
	);
});

Deno.test("the same diamond in atum runs its effect once per change, consistent", () => {
	// Given: s → a and b → an effect logging the pair
	const world = realm({ panics: definePanicRuntime() });
	const s = signal({ realm: world, initial: FIRST });
	const pairs: string[] = [];
	root({
		realm: world,
		run: () => {
			const a = memo({ realm: world, compute: () => s.reader.get() * 10 });
			const b = memo({ realm: world, compute: () => s.reader.get() * 100 });
			effect({
				realm: world,
				run: () => void pairs.push(`${a.get()},${b.get()}`),
			});
		},
	});

	// When: s changes
	s.writer.set(SECOND);

	// Then: one run for the first value, one for the change, never 20,100
	assertEquals(
		pairs,
		["10,100", "20,200"],
		"atum should run the effect once per change, with a consistent pair",
	);
});
