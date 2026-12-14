/**
 * `effect`: a side effect that runs once per change and never sees half of
 * one (an effect nested in another's run waits for its owner's re-run when
 * the owner is queued). A diamond runs it once with a consistent pair, `batch` gives one run
 * for two writes, an effect's own write converges, a runaway loop panics
 * at the flush's pass limit, and a panicking effect ends `Panicked` while
 * its siblings keep running, as does one whose body returns a thenable
 * (`atum/AsyncEffect`), its promise's rejection handled.
 */

import { Ready } from "@sekhmet/enum/poll";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { effect } from "./effect.ts";
import { Disposed } from "./effect-end/main/mod.ts";
import { FLUSH_PASS_LIMIT } from "./flush.ts";
import { memo } from "./memo.ts";
import { type Realm, realm, stateOf } from "./realm.ts";
import { batch, root } from "./scope.ts";
import { signal } from "./signal.ts";

/** Whether a payload is a panic caused by an `atum/AsyncEffect` issue. */
function isAsyncEffectPanic(payload: unknown): boolean {
	return (
		payload instanceof Panic &&
		readIssue(payload.cause)?.code() === "atum/AsyncEffect"
	);
}

/** Lets the event loop turn, so a rejection left unhandled would surface. */
function turnTheLoop(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

/** A fresh realm, and the panics its boundary reported. */
function watchedRealm(): {
	readonly world: Realm;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	return { world: realm({ panics }), reported };
}

Deno.test("a diamond runs its effect once per change, with a consistent pair", () => {
	// Given: s → a (×10) and b (×100) → an effect logging the pair
	const { world } = watchedRealm();
	const pairs: string[] = [];
	const s = signal({ realm: world, initial: 1 });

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

	// When: s is written
	s.writer.set(2);

	// Then: one run per change, never the glitch "20,100"
	assertEquals(
		pairs,
		["10,100", "20,200"],
		"the effect should run once per change, with a consistent pair",
	);
});

Deno.test("batch gives one run for two writes", () => {
	// Given: an effect reading two signals
	const { world } = watchedRealm();
	const first = signal({ realm: world, initial: "Ada" });
	const last = signal({ realm: world, initial: "Lovelace" });
	const names: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					names.push(`${first.reader.get()} ${last.reader.get()}`);
				},
			});
		},
	});

	// When: both are written in one batch
	batch({
		realm: world,
		run: () => {
			first.writer.set("Grace");
			last.writer.set("Hopper");
		},
	});

	// Then: the effect ran once more, seeing both writes
	assertEquals(
		names,
		["Ada Lovelace", "Grace Hopper"],
		"one batch should give one run",
	);
});

Deno.test("an effect that writes what it reads converges", () => {
	// Given: an effect that raises a signal until it reaches a ceiling
	/** Where the effect stops raising. */
	const CEILING = 5;

	const { world } = watchedRealm();
	const level = signal({ realm: world, initial: 0 });
	let runs = 0;

	// When: the effect is made
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					runs++;
					if (level.reader.get() < CEILING) {
						level.writer.set(level.reader.get() + 1);
					}
				},
			});
		},
	});

	// Then: it ran until the write stopped changing anything
	assertEquals(
		level.reader.get(),
		CEILING,
		"the loop should reach the ceiling",
	);

	assertEquals(runs, CEILING + 1, "it should run once per raise, plus one");
});

Deno.test("a runaway loop panics at the flush's pass limit", () => {
	// Given: an effect that always writes what it reads
	const { world } = watchedRealm();
	const count = signal({ realm: world, initial: 0 });
	let runs = 0;

	// When: the effect is made
	const panic = assertThrows(
		() => {
			root({
				realm: world,
				run: () => {
					effect({
						realm: world,
						run: () => {
							runs++;
							count.writer.set(count.reader.get() + 1);
						},
					});
				},
			});
		},
		Panic,
		undefined,
		"a runaway loop should panic",
	);

	// Then: it ran once, then once per pass, and the panic names the cap
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/RunawayFlush",
		"the panic should carry atum/RunawayFlush",
	);

	assertEquals(runs, FLUSH_PASS_LIMIT + 1, "it should run at most 100 passes");
});

Deno.test("a panicking effect ends Panicked while its siblings run", () => {
	/** The value the first effect throws on. */
	const FAILING = 2;

	/** A value written after the first effect ended. */
	const LATER = 3;

	// Given: two effects on one signal, the first throwing on FAILING
	const { world, reported } = watchedRealm();
	const s = signal({ realm: world, initial: 1 });
	const seen: number[] = [];
	const { value: fragile } = root({
		realm: world,
		run: () => {
			const fragile = effect({
				realm: world,
				run: () => {
					if (s.reader.get() === FAILING) throw new Error("failing");
				},
			});
			effect({ realm: world, run: () => void seen.push(s.reader.get()) });
			return fragile;
		},
	});

	// When: s is written twice
	s.writer.set(FAILING);
	s.writer.set(LATER);

	// Then: the first ended Panicked, reported once, and the sibling saw both
	const end = fragile.ended.poll().expectReady("the effect should have ended");

	assert(
		end.isPanickedAnd((payload) => payload === reported[0]),
		"the effect should end Panicked with the reported panic",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");

	assertEquals(seen, [1, FAILING, LATER], "the sibling should keep running");
});

Deno.test("an async body ends its effect Panicked with atum/AsyncEffect while its siblings run", async () => {
	/** A value written after the async effect ended. */
	const LATER = 2;

	// Given: an async effect beside a sibling, both reading s
	const { world, reported } = watchedRealm();
	const s = signal({ realm: world, initial: 1 });
	const seen: number[] = [];
	let asyncRuns = 0;
	const { value: hopeful } = root({
		realm: world,
		run: () => {
			const hopeful = effect({
				realm: world,
				run: async () => {
					asyncRuns++;
					s.reader.get();
					await null;
				},
			});
			effect({ realm: world, run: () => void seen.push(s.reader.get()) });
			return hopeful;
		},
	});

	// When: s is written after both first ran
	s.writer.set(LATER);
	await turnTheLoop();

	// Then: the async effect ended Panicked at its first run, reported once
	const end = hopeful.ended.poll().expectReady("the effect should have ended");

	assert(
		end.isPanickedAnd((payload) => {
			return isAsyncEffectPanic(payload) && payload === reported[0];
		}),
		"the effect should end Panicked with the reported atum/AsyncEffect panic",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");

	assertEquals(asyncRuns, 1, "the ended effect should not run again");

	assertEquals(seen, [1, LATER], "the sibling should run at the next flush");
});

Deno.test("a body returning a thenable panics with atum/AsyncEffect, never calling its then", () => {
	/** The value on which the body returns a thenable. */
	const THENABLE_AT = 2;

	// Given: an effect whose body returns a non-promise thenable on THENABLE_AT
	const { world, reported } = watchedRealm();
	const s = signal({ realm: world, initial: 1 });
	let thenCalls = 0;
	const { value: fragile } = root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: () => {
					if (s.reader.get() !== THENABLE_AT) return;
					// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
					return { then: () => void thenCalls++ };
				},
			});
		},
	});

	// When: s becomes THENABLE_AT
	s.writer.set(THENABLE_AT);

	// Then: it ended Panicked with atum/AsyncEffect, and then was never called
	const end = fragile.ended.poll().expectReady("the effect should have ended");

	assert(
		end.isPanickedAnd(isAsyncEffectPanic),
		"the effect should end Panicked with atum/AsyncEffect",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");

	assertEquals(thenCalls, 0, "the thenable's then should never be called");
});

Deno.test("a rejected promise from an effect's body is handled, never unhandled", async () => {
	// Given: an async body that throws after its await, rejecting its promise
	const { world, reported } = watchedRealm();
	const { value: failing } = root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: async () => {
					await null;
					throw new Error("thrown after the await");
				},
			});
		},
	});

	// When: the event loop turns, as an unhandled rejection would fail this test
	await turnTheLoop();

	// Then: only atum/AsyncEffect was reported; the rejection was handled
	assert(
		failing.ended
			.poll()
			.expectReady("the effect should have ended")
			.isPanicked(),
		"the effect should end Panicked",
	);

	assertEquals(reported.length, 1, "only one panic should be reported");

	assert(
		isAsyncEffectPanic(reported[0]),
		"the reported panic should carry atum/AsyncEffect",
	);
});

Deno.test("an async first run inside a batch ends the effect before effect returns, and the batch commits", () => {
	/** The value the batch writes beside the effect. */
	const WRITTEN = 5;

	// Given: a root whose run opens a batch that writes s and makes an async effect
	const { world, reported } = watchedRealm();
	const s = signal({ realm: world, initial: 1 });
	let endedOnReturn = false;

	// When: the effect's first run happens inside effect(...), in the batch
	const { value: made } = root({
		realm: world,
		run: () => {
			return batch({
				realm: world,
				run: () => {
					s.writer.set(WRITTEN);
					const made = effect({ realm: world, run: async () => {} });
					endedOnReturn = made.ended.poll().isReady();
					return made;
				},
			});
		},
	});

	// Then: effect returned an effect already ended, and the batch committed
	assert(endedOnReturn, "effect should return an effect that already ended");

	assert(
		made.ended
			.poll()
			.expectReady("the effect should have ended")
			.isPanickedAnd(isAsyncEffectPanic),
		"the effect should end Panicked with atum/AsyncEffect",
	);

	assertEquals(reported.length, 1, "the panic should be reported once");

	assertEquals(s.reader.peek(), WRITTEN, "the batch's write should commit");
});

Deno.test("onCleanup runs before the next run, and when the effect ends", () => {
	// Given: an effect that registers a cleanup on each run
	const { world } = watchedRealm();
	const s = signal({ realm: world, initial: "a" });
	const log: string[] = [];
	const { lifetime } = root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: ({ onCleanup }) => {
					const value = s.reader.get();
					log.push(`run ${value}`);
					onCleanup(() => void log.push(`clean ${value}`));
				},
			});
		},
	});

	// When: s changes, then the root ends
	s.writer.set("b");
	lifetime.end();

	// Then: each run's cleanup ran before the next run, and the last at the end
	assertEquals(
		log,
		["run a", "clean a", "run b", "clean b"],
		"each run's cleanup should run before the next run or the end",
	);
});

Deno.test("ending its owner disposes an effect", () => {
	// Given: an effect owned by a root
	const { world } = watchedRealm();
	const s = signal({ realm: world, initial: 0 });
	const seen: number[] = [];
	const { lifetime, value: watcher } = root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: () => void seen.push(s.reader.get()),
			});
		},
	});

	// When: the root ends, then s changes
	lifetime.end();
	s.writer.set(1);

	// Then: the effect ended Disposed and never ran again
	assertEquals(
		watcher.ended.poll(),
		Ready(Disposed()),
		"the effect should end Disposed",
	);

	assertEquals(seen, [0], "a disposed effect should not run");
});

Deno.test("effects made in a run are disposed when the run is replaced", () => {
	// Given: an outer effect that makes an inner one on each run
	const { world } = watchedRealm();
	const outer = signal({ realm: world, initial: 1 });
	const inner = signal({ realm: world, initial: "x" });
	const log: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					const round = outer.reader.get();
					effect({
						realm: world,
						run: () => void log.push(`${round}${inner.reader.get()}`),
					});
				},
			});
		},
	});

	// When: the outer re-runs, then the inner signal changes
	outer.writer.set(2);
	inner.writer.set("y");

	// Then: only the second round's inner effect is still alive
	assertEquals(
		log,
		["1x", "2x", "2y"],
		"the first round's inner effect should be disposed",
	);
});

Deno.test("an effect made with no owner panics with atum/Unowned", () => {
	// Given: a realm with no root running
	const { world } = watchedRealm();

	// When: an effect is made
	const panic = assertThrows(
		() => effect({ realm: world, run: () => {} }),
		Panic,
		undefined,
		"an unowned effect should panic",
	);

	// Then: the panic carries atum/Unowned
	assertEquals(
		readIssue(panic.cause)?.code(),
		"atum/Unowned",
		"the panic should carry atum/Unowned",
	);
});

Deno.test("scheduleFlush defers effects until it runs the flush", () => {
	// Given: a realm whose flushes are held, and an effect
	const held: (() => void)[] = [];
	const panics = definePanicRuntime();
	const world = realm({
		panics,
		scheduleFlush: (flush) => void held.push(flush),
	});
	const s = signal({ realm: world, initial: 1 });
	const seen: number[] = [];
	root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: () => void seen.push(s.reader.get()),
			});
		},
	});

	// When: s is written twice, then the held flush runs
	s.writer.set(2);
	s.writer.set(3);
	const beforeFlush = [...seen];
	for (const flush of held) flush();

	// Then: the effect waited, then ran once with the last value
	assertEquals(beforeFlush, [1], "the effect should wait for the flush");

	assertEquals(seen, [1, 3], "the deferred flush should run the effect once");
});

Deno.test("a runaway flush leaves no memo marked, so a later write reaches its readers", () => {
	/** A value written once the runaway loop is gone. */
	const AFTER_RUNAWAY = 21;

	// Given: a loop that never converges, writing `s` each pass, and an effect reading `doubled`
	const { world } = watchedRealm();
	const go = signal({ realm: world, initial: false });
	const counter = signal({ realm: world, initial: 0 });
	const s = signal({ realm: world, initial: 0 });
	const doubled = memo({ realm: world, compute: () => s.reader.get() * 2 });
	const seen: number[] = [];
	const looper = root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					if (!go.reader.get()) return;
					const next = counter.reader.get() + 1;
					s.writer.set(next);
					counter.writer.set(next);
				},
			});
		},
	});
	root({
		realm: world,
		run: () => {
			return effect({ realm: world, run: () => void seen.push(doubled.get()) });
		},
	});

	assertThrows(
		() => go.writer.set(true),
		Panic,
		undefined,
		"the loop should run away",
	);

	looper.lifetime.end();
	const before = seen.length;

	// When: `s` is written after the runaway
	s.writer.set(AFTER_RUNAWAY);

	// Then: the dropped effect hears the memo again and runs once
	assertEquals(
		seen.slice(before),
		[AFTER_RUNAWAY * 2],
		"the effect should run once with the memo's new value",
	);
});

Deno.test("an effect that catches a memo's throw hears the memo recover", () => {
	/** What the memo computes whenever it doesn't throw. */
	const RECOVERED = 7;

	// Given: a memo that throws while `s` is negative, and an effect that catches it
	const { world } = watchedRealm();
	const s = signal({ realm: world, initial: 1 });
	const constant = memo({
		realm: world,
		compute: () => {
			if (s.reader.get() < 0) throw new RangeError("negative");
			return RECOVERED;
		},
	});
	const shown: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					try {
						shown.push(String(constant.get()));
					} catch {
						shown.push("error");
					}
				},
			});
		},
	});

	// When: `s` turns negative, then back, so the memo recovers to its old value
	s.writer.set(-1);
	s.writer.set(1);

	// Then: the effect saw the throw, then the recovery
	assertEquals(
		shown,
		[String(RECOVERED), "error", String(RECOVERED)],
		"a caught throw should keep the memo as a source, and its recovery should reach the effect",
	);
});

Deno.test("a batch whose body throws rolls its writes back, runs no effect, then rethrows", () => {
	// Given: an effect reading a signal
	const { world } = watchedRealm();
	const s = signal({ realm: world, initial: 0 });
	const seen: number[] = [];
	root({
		realm: world,
		run: () => {
			return effect({
				realm: world,
				run: () => void seen.push(s.reader.get()),
			});
		},
	});
	const thrown = new Error("bail");

	// When: a batch writes the signal, then throws
	const caught = assertThrows(
		() => {
			batch({
				realm: world,
				run: () => {
					s.writer.set(1);
					throw thrown;
				},
			});
		},
		Error,
		undefined,
		"the body's throw should reach the caller",
	);

	// Then: the same throw arrived, the write is undone, and the effect never ran for it
	assert(caught === thrown, "the batch should rethrow the body's own payload");

	assertEquals(s.reader.peek(), 0, "the batch's write should be rolled back");

	assertEquals(seen, [0], "no effect should run for a rolled-back batch");
});

Deno.test("the flush's count of queued owners follows marks, rollbacks and flushes", () => {
	// Given: a parent effect, reading `a`, that owns a child reading `b`
	const { world } = watchedRealm();
	const { flush } = stateOf(world);
	const a = signal({ realm: world, initial: 0 });
	const b = signal({ realm: world, initial: 0 });
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					a.reader.get();
					effect({ realm: world, run: () => void b.reader.get() });
				},
			});
		},
	});
	const counts: number[] = [];

	// When: a batch marks both and throws, then another marks both and commits
	try {
		batch({
			realm: world,
			run: () => {
				a.writer.set(1);
				b.writer.set(1);
				counts.push(flush.queuedOwners);
				throw new Error("roll back");
			},
		});
	} catch {
		counts.push(flush.queuedOwners);
	}
	batch({
		realm: world,
		run: () => {
			a.writer.set(2);
			b.writer.set(2);
		},
	});
	counts.push(flush.queuedOwners);

	// Then: the queued parent counted while marked, and nothing once rolled back or flushed
	assertEquals(
		counts,
		[1, 0, 0],
		"only a queued owner with a live child should count",
	);
});
