/**
 * A telemetry library's metrics, built on one channel of measurements. An
 * app holds instruments from a `Meter`: a counter (it only goes up, so a
 * negative add is refused), an up-down counter, a gauge, and a histogram
 * with explicit bucket boundaries. Each recording is a measurement with
 * attributes, sent into the stream.
 *
 * A collector, written with `operator`, aggregates the stream per
 * instrument and attribute set, and on a timer it sends one collection per
 * interval, its window read from the scheduler's clock, so a
 * `VirtualScheduler` makes every window exact. With delta temporality each
 * collection holds what was recorded in its window; with cumulative
 * temporality each holds everything since the collector started. A
 * cardinality limit folds the attribute sets past it into one overflow
 * series. An observable gauge is a callback the collector polls at each
 * collection, and the collector arms its timer only while something reads
 * its output, through its sink's audience, so nothing is polled for nobody.
 * Shutting the meter down sends the last, partial collection before the
 * end, and a recording after it is refused, and the caller can tell.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `Sender`, `operator` (its sink's
 * `meta.audience()`, `forward` and `release`), `map`, `closeWhenUnobserved`
 * and `VirtualScheduler`'s `pending`, with `@sekhmet/enum`'s `Result`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, type Result } from "@sekhmet/enum/result";
import {
	type Cancel,
	channel,
	type Ending,
	operator,
	type Receiver,
	type Scheduler,
	type Sender,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** What a measurement is about: keys and values, all strings. */
type Attributes = Readonly<Record<string, string>>;

/** An instrument, by what its measurements mean. */
type Instrument =
	| { readonly kind: "counter"; readonly name: string }
	| { readonly kind: "upDownCounter"; readonly name: string }
	| { readonly kind: "gauge"; readonly name: string }
	| {
			readonly kind: "histogram";
			readonly name: string;
			readonly boundaries: readonly number[];
	  };
// {}

/** One recording, as the collector hears it. */
interface Measurement {
	readonly instrument: Instrument;
	readonly value: number;
	readonly attributes: Attributes;
}

/** What an app passes to record one value. */
interface Recording {
	readonly value: number;
	readonly attributes?: Attributes;
}

/** Why a recording was refused: expected, so typed. */
type Refusal =
	| { readonly kind: "Negative"; readonly value: number }
	| { readonly kind: "ShutDown"; readonly ending: Ending };
// {}

/** Records one value; `Err` says why it was refused. */
type Recorder = (recording: Recording) => Result<void, Refusal>;

/** What an app holds: a factory of instruments over one stream. */
interface Meter {
	/** A sum that only goes up: a negative add is refused. */
	readonly counter: (name: string) => { readonly add: Recorder };
	/** A sum that goes up and down. */
	readonly upDownCounter: (name: string) => { readonly add: Recorder };
	/** A value whose last recording in a window wins. */
	readonly gauge: (name: string) => { readonly record: Recorder };
	/** A distribution, counted into buckets with upper-inclusive bounds. */
	readonly histogram: (options: {
		readonly name: string;
		readonly boundaries: readonly number[];
	}) => { readonly record: Recorder };
}

/** What a collection keeps per series. */
type Aggregate =
	| { readonly kind: "sum"; readonly value: number }
	| { readonly kind: "lastValue"; readonly value: number }
	| {
			readonly kind: "histogram";
			readonly boundaries: readonly number[];
			readonly counts: readonly number[];
			readonly sum: number;
			readonly count: number;
	  };
// {}

/** One series in a collection: an instrument and an attribute set. */
interface Point {
	readonly instrument: string;
	readonly attributes: Attributes;
	readonly aggregate: Aggregate;
}

/** What a collector sends once per interval: a window and its points. */
interface Collection {
	readonly start: number;
	readonly end: number;
	readonly points: readonly Point[];
}

/** Whether each collection holds its own window, or everything so far. */
type Temporality = "delta" | "cumulative";

/** A value an observable gauge's callback reports. */
interface Observation {
	readonly value: number;
	readonly attributes: Attributes;
}

/** A gauge the collector asks for its values, at each collection. */
interface ObservableGauge {
	readonly name: string;
	readonly observe: () => readonly Observation[];
}

/** How long a collection interval lasts, in ms. */
const INTERVAL = 1000;

/** The attribute set the series past a cardinality limit fold into. */
const OVERFLOW: Attributes = { "otel.metric.overflow": "true" };

/** A meter that sends each recording into `sender`. */
function createMeter(sender: Sender<Measurement>): Meter {
	const send = (instrument: Instrument): Recorder => {
		return ({ value, attributes = {} }) => {
			return sender
				.send({ instrument, value, attributes })
				.mapErr((ending): Refusal => ({ kind: "ShutDown", ending }));
			// {}
		};
	};
	return {
		counter: (name) => {
			const add = send({ kind: "counter", name });
			return {
				add: (recording) => {
					if (recording.value < 0) {
						return Err({ kind: "Negative", value: recording.value });
					}
					return add(recording);
				},
			};
		},
		upDownCounter: (name) => ({ add: send({ kind: "upDownCounter", name }) }),
		gauge: (name) => ({ record: send({ kind: "gauge", name }) }),
		histogram: ({ name, boundaries }) => {
			return { record: send({ kind: "histogram", name, boundaries }) };
		},
	};
}

/** A series' identity: its instrument's name and its sorted attributes. */
function seriesKey({
	instrument,
	attributes,
}: {
	readonly instrument: string;
	readonly attributes: Attributes;
}): string {
	const sorted = Object.entries(attributes).sort(([a], [b]) => {
		return a.localeCompare(b);
	});
	return `${instrument}${JSON.stringify(sorted)}`;
}

/** An empty aggregate for an instrument. */
function emptyAggregate(instrument: Instrument): Aggregate {
	switch (instrument.kind) {
		case "counter":
		case "upDownCounter":
			return { kind: "sum", value: 0 };
		case "gauge":
			return { kind: "lastValue", value: 0 };
		case "histogram":
			return {
				kind: "histogram",
				boundaries: instrument.boundaries,
				counts: Array.from(
					{ length: instrument.boundaries.length + 1 },
					() => 0,
				),
				sum: 0,
				count: 0,
			};
	}
}

/** An aggregate with one more value in it. */
function aggregate({
	into,
	value,
}: {
	readonly into: Aggregate;
	readonly value: number;
}): Aggregate {
	switch (into.kind) {
		case "sum":
			return { kind: "sum", value: into.value + value };
		case "lastValue":
			return { kind: "lastValue", value };
		case "histogram": {
			const boundaries = into.boundaries;
			const found = boundaries.findIndex((bound) => value <= bound);
			const bucket = found < 0 ? boundaries.length : found;
			return {
				kind: "histogram",
				boundaries,
				counts: into.counts.map((n, i) => (i === bucket ? n + 1 : n)),
				sum: into.sum + value,
				count: into.count + 1,
			};
		}
	}
}

/** One series being aggregated. */
interface Series {
	readonly instrument: Instrument;
	readonly attributes: Attributes;
	aggregate: Aggregate;
}

/**
 * Aggregates measurements per instrument and attribute set, and sends a
 * collection every `interval`, polling `observables` for theirs first. Its
 * timer runs only while its output has an observer. Past
 * `cardinalityLimit` series an instrument's new attribute sets fold into
 * one `OVERFLOW` series, which counts toward the limit. When the stream
 * ends it sends the last, partial collection before the end, unless a
 * collection at that same time already holds everything.
 */
function collect<R>({
	interval,
	temporality,
	cardinalityLimit,
	observables = [],
	scheduler,
}: {
	readonly interval: number;
	readonly temporality: Temporality;
	readonly cardinalityLimit: number;
	readonly observables?: readonly ObservableGauge[];
	readonly scheduler: Scheduler;
}): (source: Receiver<Measurement, R>) => Receiver<Collection, R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				const series = new Map<string, Series>();
				const startedAt = scheduler.now();
				let windowStart = startedAt;
				let cancel: Cancel | undefined;
				let recordedSince = false;

				const seriesFor = ({ instrument, attributes }: Measurement): Series => {
					const name = instrument.name;
					const found = series.get(seriesKey({ instrument: name, attributes }));
					if (found !== undefined) return found;
					const held = [...series.values()].filter((s) => {
						return s.instrument.name === name;
					}).length;
					const kept = held < cardinalityLimit - 1 ? attributes : OVERFLOW;
					const key = seriesKey({ instrument: name, attributes: kept });
					const existing = series.get(key);
					if (existing !== undefined) return existing;
					const created: Series = {
						instrument,
						attributes: kept,
						aggregate: emptyAggregate(instrument),
					};
					series.set(key, created);
					return created;
				};

				const record = (measurement: Measurement): void => {
					const target = seriesFor(measurement);
					target.aggregate = aggregate({
						into: target.aggregate,
						value: measurement.value,
					});
					recordedSince = true;
				};

				const collectNow = (): void => {
					for (const { name, observe } of observables) {
						for (const { value, attributes } of observe()) {
							record({
								instrument: { kind: "gauge", name },
								value,
								attributes,
							});
						}
					}
					const end = scheduler.now();
					const points = [...series.values()].map((s) => {
						return {
							instrument: s.instrument.name,
							attributes: s.attributes,
							aggregate: s.aggregate,
						};
					});
					const start = temporality === "delta" ? windowStart : startedAt;
					sink.send({ start, end, points });
					if (temporality === "delta") series.clear();
					windowStart = end;
					recordedSince = false;
				};

				const arm = (): void => {
					cancel = scheduler.schedule({
						work: () => {
							cancel = undefined;
							collectNow();
							arm();
						},
						delay: interval,
					});
				};

				const { observers, presence } = sink.meta.audience();
				const audience = presence();
				audience.subscribe((signal) => {
					signal.inspect(() => {
						// Act on the count now: an event's own count can be stale.
						const observed = observers() > 0;
						if (observed && cancel === undefined) arm();
						if (!observed) {
							cancel?.();
							cancel = undefined;
						}
					});
				});

				return {
					observer: (signal) => {
						core.match(signal)({
							Next: record,
							Ended: (end) => {
								cancel?.();
								cancel = undefined;
								// A window a tick just closed, with nothing since, isn't sent twice.
								if (recordedSince || scheduler.now() > windowStart) {
									collectNow();
								}
								sink.forward(end);
							},
						});
					},
					release: () => {
						cancel?.();
						audience.close();
					},
				};
			},
		});
	};
}

/** A point as one line: its series, then its aggregate. */
function describePoint({ instrument, attributes, aggregate }: Point): string {
	const labels = Object.entries(attributes)
		.map(([key, value]) => `${key}=${value}`)
		.join(",");
	// {}
	const series = `${instrument}{${labels}}`;
	switch (aggregate.kind) {
		case "sum":
			return `${series} sum=${aggregate.value}`;
		case "lastValue":
			return `${series} last=${aggregate.value}`;
		case "histogram":
			return `${series} count=${aggregate.count} sum=${aggregate.sum} buckets=${aggregate.counts.join("|")}`;
	}
}

/**
 * An exporter that keeps each collection it hears as lines, one per point,
 * each prefixed with its window, and notes the end.
 */
function memoryExporter(source: Receiver<Collection>): {
	readonly lines: string[];
	readonly ended: () => boolean;
	readonly leave: () => void;
} {
	const lines: string[] = [];
	let ended = false;
	const subscription = source.subscribe((signal) => {
		core.match(signal)({
			Next: ({ start, end, points }) => {
				const window = `[${start},${end})`;
				if (points.length === 0) lines.push(`${window} (empty)`);
				for (const point of points) {
					lines.push(`${window} ${describePoint(point)}`);
				}
			},
			Ended: () => {
				ended = true;
			},
		});
	});
	return { lines, ended: () => ended, leave: () => subscription.close() };
}

/** Runs `work` at `at` on the scheduler's clock. */
function at({
	scheduler,
	time,
	work,
}: {
	readonly scheduler: Scheduler;
	readonly time: number;
	readonly work: () => void;
}): void {
	scheduler.schedule({ work, delay: time - scheduler.now() });
}

/**
 * Moves a virtual clock to `time` by running a no-op there. `run()` drains
 * every task, so this stops at `time` only when nothing is due after it.
 */
function advanceTo({
	scheduler,
	time,
}: {
	readonly scheduler: VirtualScheduler;
	readonly time: number;
}): void {
	at({ scheduler, time, work: () => undefined });
	scheduler.run();
}

/** A meter, its collected stream, and the clock both run on. */
function pipeline({
	temporality,
	cardinalityLimit = Number.POSITIVE_INFINITY,
	observables = [],
}: {
	readonly temporality: Temporality;
	readonly cardinalityLimit?: number;
	readonly observables?: readonly ObservableGauge[];
}): {
	readonly scheduler: VirtualScheduler;
	readonly meter: Meter;
	readonly collections: Receiver<Collection>;
	readonly shutdown: () => void;
} {
	const scheduler = new VirtualScheduler();
	const measurements = channel<Measurement>({ panics: definePanicRuntime() });
	return {
		scheduler,
		meter: createMeter(measurements.sender),
		collections: measurements.receiver.through(
			collect({
				interval: INTERVAL,
				temporality,
				cardinalityLimit,
				observables,
				scheduler,
			}),
		),
		shutdown: () => measurements.sender.close(),
	};
}

/** A route an app's requests are counted under. */
const HOME = { route: "/" };

/** Another route. */
const CART = { route: "/cart" };

/**
 * Two windows of requests: three to the home page and one to the cart in
 * the first, one to the home page in the second, and the meter shut down
 * at the end of the second window.
 */
function twoWindowsOfRequests({
	scheduler,
	meter,
	shutdown,
}: {
	readonly scheduler: Scheduler;
	readonly meter: Meter;
	readonly shutdown: () => void;
}): void {
	const requests = meter.counter("http.requests");
	at({
		scheduler,
		time: 100,
		work: () => {
			requests.add({ value: 2, attributes: HOME });
			requests.add({ value: 1, attributes: CART });
			requests.add({ value: 1, attributes: HOME });
		},
	});
	at({
		scheduler,
		time: 1500,
		work: () => void requests.add({ value: 1, attributes: HOME }),
	});
	at({ scheduler, time: 2 * INTERVAL, work: shutdown });
}

Deno.test("with delta temporality each window holds only what was recorded in it", () => {
	// Given: a delta pipeline read by an exporter, and two windows of requests
	const metrics = pipeline({ temporality: "delta" });
	const exporter = memoryExporter(metrics.collections);
	twoWindowsOfRequests(metrics);

	// When: the timeline plays
	metrics.scheduler.run();

	// Then: the first window summed each route on its own; the second held
	// only the home page, and the cart, idle, was left out
	assertEquals(
		exporter.lines,
		[
			"[0,1000) http.requests{route=/} sum=3",
			"[0,1000) http.requests{route=/cart} sum=1",
			"[1000,2000) http.requests{route=/} sum=1",
		],
		"each delta window should hold its own sums only",
	);

	assert(
		exporter.ended(),
		"the exporter should hear the end after the last window",
	);
});

Deno.test("with cumulative temporality each collection holds everything since the start", () => {
	// Given: the same requests, through a cumulative pipeline
	const metrics = pipeline({ temporality: "cumulative" });
	const exporter = memoryExporter(metrics.collections);
	twoWindowsOfRequests(metrics);

	// When: the timeline plays
	metrics.scheduler.run();

	// Then: every collection starts at 0, the home page's sum grew, and the
	// idle cart is still reported
	assertEquals(
		exporter.lines,
		[
			"[0,1000) http.requests{route=/} sum=3",
			"[0,1000) http.requests{route=/cart} sum=1",
			"[0,2000) http.requests{route=/} sum=4",
			"[0,2000) http.requests{route=/cart} sum=1",
		],
		"each cumulative collection should hold the running totals",
	);
});

Deno.test("a counter refuses a negative add; an up-down counter and a gauge take any value", () => {
	// Given: a delta pipeline, and a queue measured three ways
	const metrics = pipeline({ temporality: "delta" });
	const exporter = memoryExporter(metrics.collections);
	const processed = metrics.meter.counter("jobs.processed");
	const depth = metrics.meter.upDownCounter("queue.depth");
	const memory = metrics.meter.gauge("process.memory");

	// When: the queue fills and drains in one window, and a counter is
	// asked to go down
	depth.add({ value: 5 });
	processed.add({ value: 3 });
	depth.add({ value: -3 });
	memory.record({ value: 512 });
	depth.add({ value: -4 });
	memory.record({ value: 384 });
	const refused = processed.add({ value: -1 });
	at({ scheduler: metrics.scheduler, time: INTERVAL, work: metrics.shutdown });
	metrics.scheduler.run();

	// Then: the counter refused the negative add and said why, the up-down
	// counter went below zero, and the gauge kept its last value
	assert(
		refused.isErrAnd((refusal) => refusal.kind === "Negative"),
		"a negative add to a counter should be refused as negative",
	);

	assertEquals(
		exporter.lines,
		[
			"[0,1000) queue.depth{} sum=-2",
			"[0,1000) jobs.processed{} sum=3",
			"[0,1000) process.memory{} last=384",
		],
		"the window should hold the sums and the gauge's last value",
	);
});

Deno.test("a histogram counts each value into the first bucket whose bound holds it", () => {
	// Given: a latency histogram with bounds at 100, 250 and 500ms
	const metrics = pipeline({ temporality: "delta" });
	const exporter = memoryExporter(metrics.collections);
	const latency = metrics.meter.histogram({
		name: "http.latency",
		boundaries: [100, 250, 500],
	});

	// When: five requests are timed, one on a bound, then the meter shuts down
	for (const value of [50, 100, 120, 300, 900]) latency.record({ value });
	metrics.shutdown();

	// Then: the last, partial collection came before the end, with 50 and
	// 100 in the first bucket, and 900 past the last bound
	assertEquals(
		exporter.lines,
		["[0,0) http.latency{} count=5 sum=1470 buckets=2|1|1|1"],
		"the bounds should be upper-inclusive, with one bucket past the last",
	);

	assert(exporter.ended(), "the exporter should hear the end after it");
});

/** The user who logs in in both windows of the cardinality scenario. */
const RETURNING_USER = "ada";

Deno.test("past the cardinality limit new attribute sets fold into one overflow series", () => {
	// Given: a cumulative pipeline that keeps three series per instrument,
	// the overflow series among them
	const metrics = pipeline({ temporality: "cumulative", cardinalityLimit: 3 });
	const exporter = memoryExporter(metrics.collections);
	const logins = metrics.meter.counter("logins");

	// When: four users log in in the first window, and in the second the
	// first user again and a fifth
	for (const user of [RETURNING_USER, "bo", "cy", "di"]) {
		logins.add({ value: 1, attributes: { user } });
	}
	at({
		scheduler: metrics.scheduler,
		time: 1500,
		work: () => {
			logins.add({ value: 1, attributes: { user: RETURNING_USER } });
			logins.add({ value: 1, attributes: { user: "ed" } });
		},
	});
	at({
		scheduler: metrics.scheduler,
		time: 2 * INTERVAL,
		work: metrics.shutdown,
	});
	metrics.scheduler.run();

	// Then: the first two users kept their series; the rest folded into the
	// overflow series, and a series already held kept its own next window
	assertEquals(
		exporter.lines,
		[
			"[0,1000) logins{user=ada} sum=1",
			"[0,1000) logins{user=bo} sum=1",
			"[0,1000) logins{otel.metric.overflow=true} sum=2",
			"[0,2000) logins{user=ada} sum=2",
			"[0,2000) logins{user=bo} sum=1",
			"[0,2000) logins{otel.metric.overflow=true} sum=3",
		],
		"the series past the limit should fold into one overflow series",
	);
});

/** The observable gauge the polling scenarios read. */
const CPU = "cpu.load";

/** When the exporter stops reading. */
const LEAVES_AT = 2500;

/** When an exporter starts reading again. */
const REJOINS_AT = 5000;

/** An observable gauge that counts how often it has been polled. */
function polledGauge(name: string): ObservableGauge & {
	readonly polls: () => number;
} {
	let polls = 0;
	return {
		name,
		observe: () => {
			polls += 1;
			return [{ value: polls * 10, attributes: {} }];
		},
		polls: () => polls,
	};
}

Deno.test("an observable gauge is polled only while an exporter reads the collector", () => {
	// Given: a cumulative pipeline with an observable gauge, and nobody
	// reading it yet
	const cpu = polledGauge(CPU);
	const metrics = pipeline({ temporality: "cumulative", observables: [cpu] });

	// When: the clock moves to 300ms
	advanceTo({ scheduler: metrics.scheduler, time: 300 });

	// Then: unread, the collector armed no timer, so nothing was polled
	assertEquals(
		cpu.polls(),
		0,
		"nothing should be polled before an exporter reads",
	);

	// When: an exporter reads until 2500ms, and the timeline plays
	const exporter = memoryExporter(metrics.collections);
	let leftPending: readonly number[] = [];
	at({
		scheduler: metrics.scheduler,
		time: LEAVES_AT,
		work: () => {
			exporter.leave();
			leftPending = metrics.scheduler.pending();
		},
	});
	metrics.scheduler.run();

	// Then: it was polled at 1300 and 2300, and once the exporter left the
	// collector canceled its timer, so nothing was left to run
	assertEquals(
		exporter.lines,
		["[0,1300) cpu.load{} last=10", "[0,2300) cpu.load{} last=20"],
		"the gauge should be polled once per collection while read",
	);

	assertEquals(
		leftPending,
		[],
		"the collector should arm no timer once nobody reads it",
	);

	// When: another exporter reads from 5000ms, and the meter shuts down
	// at 6500ms
	advanceTo({ scheduler: metrics.scheduler, time: REJOINS_AT });
	const second = memoryExporter(metrics.collections);
	at({ scheduler: metrics.scheduler, time: 6500, work: metrics.shutdown });
	metrics.scheduler.run();

	// Then: polling resumed a full interval after it joined, and the
	// shutdown polled once more for the last collection
	assertEquals(
		second.lines,
		["[0,6000) cpu.load{} last=30", "[0,6500) cpu.load{} last=40"],
		"polling should resume for a new exporter, and run once at shutdown",
	);
});

Deno.test("a dashboard reading through a map keeps the gauge polled until the map view closes", () => {
	// Given: a gauge's collections formatted by a map, opted into
	// refcounting, and a dashboard reading that view
	const cpu = polledGauge(CPU);
	const metrics = pipeline({ temporality: "delta", observables: [cpu] });
	const formatted = metrics.collections
		.map(({ points }) => points.map(describePoint))
		.closeWhenUnobserved();
	// {}
	const dashboard = formatted.subscribe(() => {});

	// When: the dashboard leaves at 2500ms, and the timeline plays to 4000ms
	at({
		scheduler: metrics.scheduler,
		time: LEAVES_AT,
		work: () => dashboard.close(),
	});
	at({ scheduler: metrics.scheduler, time: 4000, work: metrics.shutdown });
	metrics.scheduler.run();

	// Then: the map still reads the collector, which kept polling at 3000
	// and at the shutdown, for nobody: refcounting stops at the map. M1 is
	// still open: a map stays attached until its own output closes or ends
	assertEquals(
		cpu.polls(),
		4,
		"the gauge should still be polled after the dashboard left",
	);

	// When: the same, with the map view itself closed when the dashboard leaves
	const quiet = polledGauge(CPU);
	const closing = pipeline({ temporality: "delta", observables: [quiet] });
	const view = closing.collections.map(({ points }) => {
		return points.map(describePoint);
	});
	view.subscribe(() => {});
	let closedPending: readonly number[] = [];
	at({
		scheduler: closing.scheduler,
		time: LEAVES_AT,
		work: () => {
			view.close();
			closedPending = closing.scheduler.pending();
		},
	});
	closing.scheduler.run();

	// Then: closing the map released the collector's last reader, so
	// polling stopped at 2000 and its timer with it
	assertEquals(quiet.polls(), 2, "the gauge should stop being polled");

	assertEquals(
		closedPending,
		[],
		"the collector should arm no timer once the map view closed",
	);
});

/** When the meter shuts down, mid-window. */
const SHUTDOWN_AT = 1700;

Deno.test("shutting down sends the partial window, then refuses a late recording", () => {
	// Given: a delta pipeline counting errors, and one recorded mid-window
	const metrics = pipeline({ temporality: "delta" });
	const exporter = memoryExporter(metrics.collections);
	const errors = metrics.meter.counter("errors");
	at({
		scheduler: metrics.scheduler,
		time: 1200,
		work: () => void errors.add({ value: 1 }),
	});

	// When: the meter shuts down at 1700ms, a late callback records, and
	// the clock runs on
	let shutdownPending: readonly number[] = [];
	at({
		scheduler: metrics.scheduler,
		time: SHUTDOWN_AT,
		work: () => {
			metrics.shutdown();
			shutdownPending = metrics.scheduler.pending();
		},
	});
	metrics.scheduler.run();
	const late = errors.add({ value: 1 });

	// Then: the empty first window, the partial second one, then the end;
	// the late add was refused as shut down, and the timer was canceled
	assertEquals(
		exporter.lines,
		["[0,1000) (empty)", "[1000,1700) errors{} sum=1"],
		"the last collection should cover the partial window",
	);

	assert(exporter.ended(), "the exporter should hear the end");

	assert(
		late.isErrAnd((refusal) => {
			return (
				refusal.kind === "ShutDown" &&
				refusal.ending.isClosedAnd(({ by }) => by === "sender")
			);
		}),
		"a recording after shutdown should be refused, and say so",
	);

	assertEquals(shutdownPending, [], "no timer should outlive the shutdown");
});
