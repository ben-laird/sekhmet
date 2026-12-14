---
kind: tutorial
---

# Your first reactive graph

In this tutorial you build a small thermostat display: a temperature you
set, a conversion derived from it, and a display that updates itself. On
the way you meet every piece atum has today: a realm, signals, memos,
effects, owners, `batch` and `untrack`. Each step is a complete program you
can paste into a file and run with `deno run`.

## 1. A realm and a signal

Everything reactive lives in a **realm**. It needs a panic boundary, which
is where a crashing effect will be caught and reported. A **signal** is a
value in that realm, handed out in two halves: a **reader** (`get`, `peek`)
and a **writer** (`set`, `update`). Give code the reader alone, and it can
watch the value but never change it.

```ts
import { realm, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });

assertEquals(celsius.reader.get(), 20);
celsius.writer.set(25);
assertEquals(celsius.reader.get(), 25);
celsius.writer.update((c) => c + 1);
assertEquals(celsius.reader.get(), 26);
```

Nothing reacts yet: a signal on its own is just a box.

## 2. A memo derives a value

A **memo** computes a value from what it reads. Count how often it
computes, and you see that it is lazy: it does nothing until you read it,
and then it remembers the answer.

```ts
import { memo, realm, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });
let conversions = 0;
const fahrenheit = memo({
	realm: world,
	compute: () => {
		conversions++;
		return (celsius.reader.get() * 9) / 5 + 32;
	},
});

assertEquals(conversions, 0); // nobody has asked yet
assertEquals(fahrenheit.get(), 68);
assertEquals(fahrenheit.get(), 68);
assertEquals(conversions, 1); // the second read used the cache

celsius.writer.set(100);
assertEquals(fahrenheit.get(), 212);
assertEquals(conversions, 2); // a changed source: one recompute
```

The memo found out that `celsius` changed because calling
`celsius.reader.get()` inside `compute` made `celsius` one of its
**sources**. You never listed
them; the realm watched the reads.

## 3. An effect reacts

An **effect** runs a side effect, then runs it again whenever something it
read changes. An effect must have an **owner**, which disposes it later:
make it inside `root`.

```ts
import { effect, memo, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });
const fahrenheit = memo({
	realm: world,
	compute: () => (celsius.reader.get() * 9) / 5 + 32,
});

const screen: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => {
				screen.push(`${celsius.reader.get()}°C = ${fahrenheit.get()}°F`);
			},
		});
	},
});

celsius.writer.set(30);
assertEquals(screen, ["20°C = 68°F", "30°C = 86°F"]);
```

The display read both `celsius` and `fahrenheit`, and `fahrenheit` reads
`celsius` too: a diamond. One write still updated the screen once, and the
screen never showed `30°C = 68°F`. That is **glitch-freedom**; the
explanation [How atum stays glitch-free on nun](./glitch-freedom.md) shows
how it works.

## 4. Several writes, one update

Each `set` flushes on its own, so two writes update the screen twice.
Wrap them in `batch`, a transaction, and the effect waits until the batch
returns, then runs once. (If the batch's body throws, its writes are rolled
back instead; [Undo a change with a transaction](./transactions.md) shows
how.)

```ts
import { batch, effect, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });
const room = signal({ realm: world, initial: "kitchen" });

const screen: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => {
				screen.push(`${room.reader.get()}: ${celsius.reader.get()}°C`);
			},
		});
	},
});

batch({
	realm: world,
	run: () => {
		room.writer.set("study");
		celsius.writer.set(18);
	},
});
assertEquals(screen, ["kitchen: 20°C", "study: 18°C"]);
```

## 5. Reading without reacting

Sometimes an effect needs a value without depending on it. `peek()` reads a
cell without tracking it, and `untrack` does the same for a whole block.
Here the display shows when it last refreshed, but a new clock reading
doesn't refresh it on its own.

```ts
import { effect, realm, root, signal, untrack } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });
const clock = signal({ realm: world, initial: "09:00" });

const screen: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => {
				const at = untrack({ realm: world, read: () => clock.reader.get() });
				screen.push(`${celsius.reader.get()}°C at ${at}`);
			},
		});
	},
});

clock.writer.set("09:01"); // untracked: no refresh
celsius.writer.set(21); // tracked: refreshes, and reads the clock as it is now
assertEquals(screen, ["20°C at 09:00", "21°C at 09:01"]);
```

## 6. Cleaning up

Each run of an effect can register `onCleanup`. A cleanup runs before the
next run, and when the effect ends. Ending the root's lifetime ends every
effect it owns; each effect's `ended` signal then says how it ended.

```ts
import { effect, realm, root, signal } from "@sekhmet/atum";
import { Disposed } from "@sekhmet/atum/effect-end";
import { Ready } from "@sekhmet/enum/poll";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const celsius = signal({ realm: world, initial: 20 });

const log: string[] = [];
const { value: display, lifetime } = root({
	realm: world,
	run: () => {
		return effect({
			realm: world,
			run: ({ onCleanup }) => {
				const shown = celsius.reader.get();
				log.push(`show ${shown}`);
				onCleanup(() => void log.push(`clear ${shown}`));
			},
		});
	},
});

celsius.writer.set(22);
lifetime.end();
celsius.writer.set(23); // the display is gone: nothing runs

assertEquals(log, ["show 20", "clear 20", "show 22", "clear 22"]);
assertEquals(display.ended.poll(), Ready(Disposed()));
```

## 7. When a memo throws

A throw in a memo's compute is a panic, and the memo keeps it as it keeps
a value. The realm's panic boundary reports it once, when the compute
throws; every reader after that meets that very `Panic` without the memo
computing again. An effect that reads it ends `Panicked` with it, while
its siblings keep running; one that catches the throw stays, and hears the
memo recover when a source changes.

```ts
import { effect, memo, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const panics = definePanicRuntime();
const reports: unknown[] = [];
panics.setHook(({ payload }) => void reports.push(payload));
const world = realm({ panics });
const sensor = signal({ realm: world, initial: 20 });

let computes = 0;
const celsius = memo({
	realm: world,
	compute: () => {
		computes++;
		const reading = sensor.reader.get();
		if (Number.isNaN(reading)) throw new RangeError("sensor offline");
		return reading;
	},
});

const screen: string[] = [];
root({
	realm: world,
	run: () => {
		for (const room of ["kitchen", "study"]) {
			effect({
				realm: world,
				run: () => {
					try {
						screen.push(`${room}: ${celsius.get()}°C`);
					} catch {
						screen.push(`${room}: offline`);
					}
				},
			});
		}
	},
});

sensor.writer.set(Number.NaN); // one compute, one report, two readers
sensor.writer.set(21); // recovers

assertEquals(computes, 3);
assertEquals(reports.length, 1);
assertEquals(screen, [
	"kitchen: 20°C",
	"study: 20°C",
	"kitchen: offline",
	"study: offline",
	"kitchen: 21°C",
	"study: 21°C",
]);
```

## What you built

A realm with two signals, a memo, and effects that update exactly once per
change, owned by a root that cleans them all up, and a memo whose panic
every reader meets once. From here:

- [How atum stays glitch-free on nun](./glitch-freedom.md) explains the
  push-marks, pull-values design underneath.
- The [glossary](./glossary.md) defines each term used here.
