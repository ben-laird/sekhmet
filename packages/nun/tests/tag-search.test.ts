/**
 * A tag search box that ignores case: typing `Deno`, then `deno`, asks for
 * the same tag, so it shouldn't search again. `distinct({ equals })`
 * compares each settled query with the one before it, case-insensitively,
 * and `stamp` numbers only the searches that actually leave, with the
 * virtual time each left at. Where `distinct` sits matters: after
 * `debounce` it compares what the typist settled on; before it, it only
 * drops repeated keystrokes, and the pause still lets a repeat through.
 *
 * `equals` is asked about each value and the last value passed, so a
 * relation that isn't transitive (a GPS fix "close to" the last one
 * reported) works as a jitter filter: a slow drift passes once it has moved
 * far enough.
 *
 * Exercises `@sekhmet/nun`'s `distinct` with `equals`, `debounce`, `stamp`
 * and `through`, on a `VirtualScheduler`.
 */

import {
	channel,
	type Envelope,
	type Receiver,
	type Scheduler,
	type Sender,
	stamp,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** How long the typist pauses before a query settles, in ms. */
const QUIET_MS = 200;

/** How far a GPS fix must move to count as a new place, in metres. */
const MIN_MOVE_M = 5;

/** Whether two tags are the same, ignoring case and surrounding space. */
function sameTag(previous: string, next: string): boolean {
	return previous.trim().toLowerCase() === next.trim().toLowerCase();
}

/** Types each text into the box at its time. */
function typeInto({
	box,
	typed,
	scheduler,
}: {
	readonly box: Sender<string>;
	readonly typed: readonly (readonly [at: number, text: string])[];
	readonly scheduler: Scheduler;
}): void {
	for (const [at, text] of typed) {
		scheduler.schedule({ work: () => void box.send(text), delay: at });
	}
}

/** Records each stamped search as `#seq @time tag`. */
function recordSearches(searches: Receiver<Envelope<string>>): string[] {
	const sent: string[] = [];
	searches.subscribe((signal) => {
		signal.inspect(({ seq, time, payload }) => {
			sent.push(`#${seq} @${time} ${payload}`);
		});
	});
	return sent;
}

/**
 * A session: `Deno`, settled; then `deno`, settled; then `deno.land`,
 * settled.
 */
const SESSION: readonly (readonly [at: number, text: string])[] = [
	[0, "De"],
	[50, "Deno"],
	[400, "deno"],
	[800, "deno.land"],
];

Deno.test("a settled query that differs only in case doesn't search again", () => {
	// Given: the box's text, debounced, then made distinct ignoring case,
	// then stamped
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const sent = recordSearches(
		box.receiver
			.debounce({ delay: QUIET_MS, scheduler })
			.distinct({ equals: sameTag })
			.through(stamp({ scheduler })),
	);
	// {}

	// When: the typist plays the session
	typeInto({ box: box.sender, typed: SESSION, scheduler });
	scheduler.run();

	// Then: two searches left, numbered 0 and 1; `deno` was the same tag
	assertEquals(
		sent,
		["#0 @250 Deno", "#1 @1000 deno.land"],
		"only a different tag should search, and stamp should count only those",
	);
});

Deno.test("distinct before debounce only drops repeated keystrokes", () => {
	// Given: the same parts, distinct first
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const sent = recordSearches(
		box.receiver
			.distinct({ equals: sameTag })
			.debounce({ delay: QUIET_MS, scheduler })
			.through(stamp({ scheduler })),
	);
	// {}

	// When: the typist plays the same session
	typeInto({ box: box.sender, typed: SESSION, scheduler });
	scheduler.run();

	// Then: `deno` was still dropped, since it came straight after `Deno`;
	// distinct never saw the pause
	assertEquals(
		sent,
		["#0 @250 Deno", "#1 @1000 deno.land"],
		"a repeat straight after its twin should still be dropped",
	);
});

Deno.test("distinct before debounce lets a repeat through once something came between", () => {
	// Given: distinct first, then debounce
	const scheduler = new VirtualScheduler();
	const box = channel<string>({ panics: definePanicRuntime() });
	const sent = recordSearches(
		box.receiver
			.distinct({ equals: sameTag })
			.debounce({ delay: QUIET_MS, scheduler })
			.through(stamp({ scheduler })),
	);
	// {}

	// When: the typist settles on `Deno`, types a stray `x` and deletes it
	// within the pause, then settles on `deno` again
	typeInto({
		box: box.sender,
		typed: [
			[0, "Deno"],
			[400, "Denox"],
			[450, "deno"],
		],
		scheduler,
	});
	scheduler.run();

	// Then: `deno` searched again: distinct saw `Denox` before it, and
	// debounce hid `Denox` itself
	assertEquals(
		sent,
		["#0 @200 Deno", "#1 @650 deno"],
		"distinct before debounce should let the repeat through",
	);
});

Deno.test("a jitter filter compares each fix with the last one reported, so a slow drift passes", () => {
	// Given: GPS fixes along one axis, in metres, made distinct by distance
	const fixes = channel<number>({ panics: definePanicRuntime() });
	const reported: number[] = [];
	fixes.receiver
		.distinct({
			equals: (previous, next) => Math.abs(next - previous) < MIN_MOVE_M,
		})
		.subscribe((signal) => {
			signal.inspect((metres) => void reported.push(metres));
		});
	// {}

	// When: the walker drifts 3m between fixes, 12m in all
	for (const metres of [0, 3, 6, 9, 12]) {
		fixes.sender.send(metres);
	}

	// Then: a fix passed each time the walker had moved far enough from the
	// last one reported, though each was close to the fix just before it
	assertEquals(
		reported,
		[0, 6, 12],
		"distinct should compare with the last value passed, not the previous one heard",
	);
});
