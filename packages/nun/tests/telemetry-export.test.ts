/**
 * A telemetry library's export pipeline. The SDK merges a stream of metric
 * points, a stream of spans and its own self-metrics into one telemetry
 * stream, enriched once with the service's resource attributes by a `map`
 * every exporter shares.
 *
 * A push exporter batches what it hears with an `operator` (a full batch, a
 * batch that waited too long on the scheduler's clock, or a force-flush
 * request from a second channel) and ships each batch from async code
 * through `values()`. A refused batch is retried with doubling backoff on
 * the same clock, then given up. The exporter's queue is bounded: a batch
 * that arrives while it is full is dropped and counted, and once the queue
 * has room the count goes back into the telemetry stream as a self-metric,
 * where every exporter sees it. A pull exporter keeps the latest value of
 * each metric and renders it when scraped.
 *
 * An exporter that panics ends alone. The SDK's `Lifetime` owns the
 * senders and every push exporter: shutting it down ends the stream,
 * flushes each exporter's last batch, and resolves only once every
 * exporter has shipped it.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `merge`, `map`, `filter`,
 * `operator`, `values` and its `ended`, `subscribe` (an observer closing
 * itself), `Subscription.ended` and `VirtualScheduler`, with
 * `@sekhmet/lifetime`'s `Lifetime`, `defer` and `adopt`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import {
	type Cancel,
	channel,
	operator,
	type Receiver,
	type Scheduler,
	type Sender,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime, Panic, type PanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** A record's attributes, as an exporter renders them. */
type Attributes = Readonly<Record<string, unknown>>;

/** One measurement of a metric. */
interface MetricPoint {
	readonly kind: "metric";
	readonly name: string;
	readonly value: number;
	readonly time: number;
	readonly attributes: Attributes;
}

/** One finished span of a trace. */
interface SpanRecord {
	readonly kind: "span";
	readonly name: string;
	readonly start: number;
	readonly end: number;
	readonly attributes: Attributes;
}

/** What flows from the SDK to its exporters. */
type Telemetry = MetricPoint | SpanRecord;

/** The app asking every push exporter to ship what it holds now. */
type FlushRequest = "flush";

/** Why the SDK ended. */
type SdkEnd = "shutdown";

/** Why a collector refused a batch: expected, so typed. */
interface ExportError {
	readonly status: number;
}

/** Ships one batch of encoded records, answering later. */
type Transport = (
	batch: readonly Encoded[],
) => Promise<Result<void, ExportError>>;

/** A record as a push exporter puts it on the wire, with its name kept. */
interface Encoded {
	readonly name: string;
	readonly wire: string;
}

/** How a push exporter batches, queues and retries. */
interface ExportPolicy {
	readonly batchSize: number;
	readonly wait: number;
	readonly capacity: number;
	readonly maxAttempts: number;
	readonly backoff: number;
}

/** What became of one batch, when its time on the clock. */
type Settled =
	| { readonly kind: "shipped"; readonly label: string; readonly time: number }
	| { readonly kind: "gaveUp"; readonly label: string; readonly time: number };
// {}

/** What a push exporter did by the time its stream ended. */
interface ExportReport {
	readonly settled: readonly Settled[];
	readonly dropped: number;
	readonly end: "ended" | "panicked";
}

/** A push exporter, as the SDK and a test see it. */
interface Exporter {
	readonly name: string;
	/** Resolves once every batch admitted so far has shipped or been given up. */
	readonly caughtUp: () => Promise<void>;
	/** Resolves once the stream has ended and the last batch has settled. */
	readonly drained: Promise<ExportReport>;
}

/** What the SDK hands each push exporter it builds. */
interface Pipeline {
	readonly telemetry: Receiver<Telemetry>;
	readonly flushes: Receiver<FlushRequest>;
	readonly selfMetrics: Sender<MetricPoint>;
	readonly scheduler: Scheduler;
	readonly panics: PanicRuntime;
}

/** The SDK: its senders, its enriched stream, and its exporters. */
interface Sdk<E extends readonly Exporter[]> {
	readonly metrics: Sender<MetricPoint>;
	readonly spans: Sender<SpanRecord>;
	readonly telemetry: Receiver<Telemetry>;
	readonly exporters: E;
	readonly enrichments: () => number;
	readonly forceFlush: () => Promise<void>;
	readonly shutdown: () => Promise<boolean>;
}

/** The service every record is enriched with. */
const RESOURCE: Attributes = { service: "checkout" };

/** The policy most scenarios ship with. */
const POLICY: ExportPolicy = {
	batchSize: 3,
	wait: 50,
	capacity: 4,
	maxAttempts: 3,
	backoff: 100,
};

/** The status an overloaded collector answers with. */
const OVERLOADED = 503;

/** How many turns of the clock and the event loop a drive may take. */
const MAX_TURNS = 50;

/** The self-metric a push exporter reports its drops as. */
const DROPPED = "exporter_dropped_total";

/** A metric point measured at `time`. */
function metric({
	name,
	value,
	time = 0,
	attributes = {},
}: {
	readonly name: string;
	readonly value: number;
	readonly time?: number;
	readonly attributes?: Attributes;
}): MetricPoint {
	return { kind: "metric", name, value, time, attributes };
}

/** A span that ran from `start` to `end`. */
function span({
	name,
	start = 0,
	end = 0,
	attributes = {},
}: {
	readonly name: string;
	readonly start?: number;
	readonly end?: number;
	readonly attributes?: Attributes;
}): SpanRecord {
	return { kind: "span", name, start, end, attributes };
}

/** A batch as its records' names joined by `+`. */
function label(batch: readonly Encoded[]): string {
	return batch.map(({ name }) => name).join("+");
}

/** Resolves after `delay` ms on the scheduler's clock. */
function sleep({
	scheduler,
	delay,
}: {
	readonly scheduler: Scheduler;
	readonly delay: number;
}): Promise<void> {
	return new Promise((resolve) => {
		scheduler.schedule({ work: () => resolve(), delay });
	});
}

/** Resolves on a later turn of the event loop. */
function nextTurn(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Plays the virtual clock and lets async code run, turn by turn, until
 * `settles` settles; fails the test if it takes more than `MAX_TURNS`.
 */
async function driveUntil<T>({
	scheduler,
	settles,
}: {
	readonly scheduler: VirtualScheduler;
	readonly settles: Promise<T>;
}): Promise<T> {
	let settled = false;
	const watched = settles.finally(() => {
		settled = true;
	});
	for (let turn = 0; turn < MAX_TURNS && !settled; turn += 1) {
		scheduler.run();
		await nextTurn();
	}

	assert(settled, `the drive should settle within ${MAX_TURNS} turns`);

	return watched;
}

/**
 * Groups values into batches: a batch flushes when it holds `size` values,
 * when its first value has waited `wait` ms, when `flushes` asks, and when
 * the source ends, just before the end. Its timer and its subscription to
 * `flushes` are released when the output ends or closes.
 */
function batch<T, R>({
	size,
	wait,
	scheduler,
	flushes,
}: {
	readonly size: number;
	readonly wait: number;
	readonly scheduler: Scheduler;
	readonly flushes: Receiver<FlushRequest>;
}): (source: Receiver<T, R>) => Receiver<readonly T[], R> {
	return (source) => {
		return operator({
			source,
			start: (sink) => {
				let pending: T[] = [];
				let cancelWait: Cancel | undefined;
				const flush = () => {
					cancelWait?.();
					cancelWait = undefined;
					if (pending.length === 0) return;
					const full = pending;
					pending = [];
					sink.send(full);
				};
				const requests = flushes.subscribe((signal) => {
					if (signal.isNext()) flush();
				});
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (value) => {
								pending.push(value);
								if (pending.length >= size) {
									flush();
									return;
								}
								cancelWait ??= scheduler.schedule({ work: flush, delay: wait });
							},
							Ended: (end) => {
								flush();
								sink.forward(end);
							},
						});
					},
					release: () => {
						cancelWait?.();
						requests.close();
					},
				};
			},
		});
	};
}

/**
 * Ships one batch, retrying a refusal after `backoff` ms, then twice that,
 * and so on, until `maxAttempts` attempts have been refused.
 */
async function shipWithRetry({
	batch,
	transport,
	policy,
	scheduler,
}: {
	readonly batch: readonly Encoded[];
	readonly transport: Transport;
	readonly policy: ExportPolicy;
	readonly scheduler: Scheduler;
}): Promise<Settled> {
	for (let attempt = 1; ; attempt += 1) {
		const result = await transport(batch);
		if (result.isOk()) {
			return { kind: "shipped", label: label(batch), time: scheduler.now() };
		}
		if (attempt >= policy.maxAttempts) {
			return { kind: "gaveUp", label: label(batch), time: scheduler.now() };
		}
		await sleep({ scheduler, delay: policy.backoff * 2 ** (attempt - 1) });
	}
}

/**
 * A push exporter: encodes each record, batches them, admits a batch to its
 * queue only while the queue has room (counting the records of a batch it
 * drops), and ships the queue from async code with retries. Once a batch
 * settles with drops unreported, it reports the running count as a
 * self-metric.
 */
function pushExporter({
	name,
	pipeline: { telemetry, flushes, selfMetrics, scheduler, panics },
	transport,
	policy = POLICY,
	encode = (record) => JSON.stringify(record),
}: {
	readonly name: string;
	readonly pipeline: Pipeline;
	readonly transport: Transport;
	readonly policy?: ExportPolicy;
	readonly encode?: (record: Telemetry) => string;
}): Exporter {
	let admitted = 0;
	let settledCount = 0;
	let dropped = 0;
	let reported = 0;
	const settled: Settled[] = [];
	const progress = channel<Settled>({ panics });
	const queue = telemetry
		.map((record): Encoded => ({ name: record.name, wire: encode(record) }))
		.let(
			batch({
				size: policy.batchSize,
				wait: policy.wait,
				scheduler,
				flushes,
			}),
		)
		.filter((full) => {
			if (admitted - settledCount >= policy.capacity) {
				dropped += full.length;
				return false;
			}
			admitted += 1;
			return true;
		});
	// {}
	const iterator = queue.values();
	const drained = (async (): Promise<ExportReport> => {
		try {
			for await (const full of iterator) {
				const outcome = await shipWithRetry({
					batch: full,
					transport,
					policy,
					scheduler,
				});
				settled.push(outcome);
				settledCount += 1;
				if (dropped > reported) {
					reported = dropped;
					selfMetrics.send(
						metric({
							name: DROPPED,
							value: dropped,
							time: scheduler.now(),
							attributes: { exporter: name },
						}),
					);
				}
				progress.sender.send(outcome);
			}
			return { settled, dropped, end: "ended" };
		} catch (payload) {
			if (!(payload instanceof Panic)) throw payload;
			return { settled, dropped, end: "panicked" };
		} finally {
			progress.sender.done();
		}
	})();
	return {
		name,
		drained,
		caughtUp: () => {
			const target = admitted;
			return new Promise((resolve) => {
				progress.receiver.subscribe((signal, subscription) => {
					if (signal.isEnded() || settledCount >= target) {
						subscription.close();
						resolve();
					}
				});
				if (settledCount >= target) resolve();
			});
		},
	};
}

/**
 * Starts the SDK: metric, span and self-metric streams merged and enriched
 * with `resource` once, a channel of flush requests, and the push exporters
 * `exporters` builds from that pipeline. Each exporter's drain is deferred
 * on the SDK's lifetime before the senders are adopted, so shutting down
 * closes the senders first, then waits for every exporter. R17's rule, the
 * wait on the producer's lifetime, doesn't fit a merge of several
 * producers: on any but the last one torn down, it waits for an arm still
 * open, and hangs.
 */
function startSdk<const E extends readonly Exporter[]>({
	panics,
	scheduler,
	resource = RESOURCE,
	exporters,
}: {
	readonly panics: PanicRuntime;
	readonly scheduler: Scheduler;
	readonly resource?: Attributes;
	readonly exporters: (pipeline: Pipeline) => E;
}): Sdk<E> {
	const app = new Lifetime<undefined, SdkEnd>({ value: undefined, panics });
	const metrics = channel<MetricPoint>({ panics });
	const spans = channel<SpanRecord>({ panics });
	const selfMetrics = channel<MetricPoint>({ panics });
	const flushes = channel<FlushRequest>({ panics });
	let enrichments = 0;
	const telemetry = metrics.receiver
		.merge([spans.receiver, selfMetrics.receiver])
		.map((record): Telemetry => {
			enrichments += 1;
			return { ...record, attributes: { ...resource, ...record.attributes } };
		});
	// {}
	const built = exporters({
		telemetry,
		flushes: flushes.receiver,
		selfMetrics: selfMetrics.sender,
		scheduler,
		panics,
	});
	for (const exporter of built) {
		app.defer(async () => void (await exporter.drained));
	}
	for (const sender of [
		selfMetrics.sender,
		spans.sender,
		metrics.sender,
		flushes.sender,
	]) {
		app.adopt({ child: sender.lifetime(), fromParent: () => undefined });
	}
	return {
		metrics: metrics.sender,
		spans: spans.sender,
		telemetry,
		exporters: built,
		enrichments: () => enrichments,
		forceFlush: async () => {
			flushes.sender.send("flush");
			await Promise.all(built.map((exporter) => exporter.caughtUp()));
		},
		shutdown: async () => {
			const report = await app.end("shutdown").wait();
			return report.isOk();
		},
	};
}

/**
 * A pull exporter: keeps the latest value of each metric and a count of
 * each span name, and renders them, Prometheus-style, when scraped.
 */
function pullExporter(telemetry: Receiver<Telemetry>): {
	readonly scrape: () => string;
} {
	const latest = new Map<string, number>();
	const series = (name: string, attributes: Attributes) => {
		const labels = Object.entries(attributes)
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([key, value]) => `${key}="${String(value)}"`);
		// {}
		return `${name}{${labels.join(",")}}`;
	};
	telemetry.subscribe((signal) => {
		if (!signal.isNext()) return;
		const record = signal.unwrap();
		if (record.kind === "metric") {
			latest.set(series(record.name, record.attributes), record.value);
			return;
		}
		const key = series("spans_total", { ...RESOURCE, span: record.name });
		latest.set(key, (latest.get(key) ?? 0) + 1);
	});
	return {
		scrape: () => {
			return [...latest.entries()]
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([key, value]) => `${key} ${value}`)
				.join("\n");
			// {}
		},
	};
}

/**
 * A collector that answers on a later microtask, refusing an attempt when
 * `refuse` says so, and logs each attempt as `time label`.
 */
function collector({
	scheduler,
	refuse = () => false,
}: {
	readonly scheduler: Scheduler;
	readonly refuse?: (batch: string, attempt: number) => boolean;
}): { readonly transport: Transport; readonly attempts: string[] } {
	const attempts: string[] = [];
	const tries = new Map<string, number>();
	return {
		attempts,
		transport: async (batch) => {
			await Promise.resolve();
			const name = label(batch);
			const attempt = (tries.get(name) ?? 0) + 1;
			tries.set(name, attempt);
			attempts.push(`${scheduler.now()} ${name}`);
			if (refuse(name, attempt)) return Err({ status: OVERLOADED });
			return Ok(undefined);
		},
	};
}

/**
 * A collector that holds every request until `open` is called, then
 * accepts it and every later one.
 */
function stalledCollector(): {
	readonly transport: Transport;
	readonly open: () => void;
} {
	let opened = false;
	const waiting: (() => void)[] = [];
	return {
		transport: async () => {
			if (!opened) await new Promise<void>((resolve) => waiting.push(resolve));
			return Ok(undefined);
		},
		open: () => {
			opened = true;
			for (const resolve of waiting.splice(0)) resolve();
		},
	};
}

/** What a test exporter heard: each record's kind and name. */
function heardBy(telemetry: Receiver<Telemetry>): string[] {
	const heard: string[] = [];
	telemetry.subscribe((signal) => {
		if (signal.isNext()) {
			const { kind, name, attributes } = signal.unwrap();
			heard.push(`${kind} ${name} ${String(attributes["service"])}`);
		}
	});
	return heard;
}

/** Each batch an exporter settled, as `kind label @time`. */
function outcomes(settled: readonly Settled[]): string[] {
	return settled.map(({ kind, label, time }) => `${kind} ${label} @${time}`);
}

Deno.test("metrics and spans merge into one stream, enriched once for every exporter", () => {
	// Given: an SDK with no push exporters, and two exporters hearing its
	// stream
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler: new VirtualScheduler(),
		exporters: () => [],
	});
	const first = heardBy(sdk.telemetry);
	const second = heardBy(sdk.telemetry);

	// When: the app records a metric and a span
	sdk.metrics.send(metric({ name: "orders", value: 1 }));
	sdk.spans.send(span({ name: "pay", start: 0, end: 12 }));

	// Then: both exporters heard both records with the service attached, and
	// each record was enriched once, not once per exporter
	const expected = ["metric orders checkout", "span pay checkout"];

	assertEquals(first, expected, "the first exporter should hear both");

	assertEquals(second, expected, "the second exporter should hear both");

	assertEquals(sdk.enrichments(), 2, "each record should be enriched once");
});

Deno.test("a scrape answers with the latest value of each metric", () => {
	// Given: an SDK with a pull exporter
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler: new VirtualScheduler(),
		exporters: () => [],
	});
	const prometheus = pullExporter(sdk.telemetry);

	// When: a gauge moves twice for one route, once for another, and two
	// spans finish
	sdk.metrics.send(
		metric({ name: "inflight", value: 3, attributes: { route: "/pay" } }),
	);
	sdk.metrics.send(
		metric({ name: "inflight", value: 1, attributes: { route: "/pay" } }),
	);
	sdk.metrics.send(
		metric({ name: "inflight", value: 7, attributes: { route: "/cart" } }),
	);
	sdk.spans.send(span({ name: "pay" }));
	sdk.spans.send(span({ name: "pay" }));

	// Then: the scrape shows each series' latest value, and the span count
	assertEquals(
		prometheus.scrape(),
		[
			'inflight{route="/cart",service="checkout"} 7',
			'inflight{route="/pay",service="checkout"} 1',
			'spans_total{service="checkout",span="pay"} 2',
		].join("\n"),
		"a scrape should render the latest value of each series",
	);
});

Deno.test("a push exporter ships a full batch at once, and a partial one on the clock", async () => {
	// Given: an SDK with one push exporter, batching three at a time or
	// after 50ms
	const scheduler = new VirtualScheduler();
	const otlp = collector({ scheduler });
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler,
		exporters: (pipeline) => [
			pushExporter({ name: "otlp", pipeline, transport: otlp.transport }),
		],
	});
	const [exporter] = sdk.exporters;

	// When: four points are recorded at once, then the clock runs on
	for (const name of ["a", "b", "c", "d"]) {
		sdk.metrics.send(metric({ name, value: 1 }));
	}
	await driveUntil({ scheduler, settles: nextTurn() });
	await driveUntil({ scheduler, settles: exporter.caughtUp() });

	// Then: the first three shipped at 0ms, and the fourth when its batch
	// had waited 50ms
	assertEquals(
		otlp.attempts,
		["0 a+b+c", "50 d"],
		"a full batch should ship at once, and a partial one after 50ms",
	);
});

Deno.test("a refused batch is retried with doubling backoff, then given up", async () => {
	// Given: a collector that refuses a+b+c twice, and d+e+f always
	const scheduler = new VirtualScheduler();
	const otlp = collector({
		scheduler,
		refuse: (batch, attempt) => {
			return batch === "d+e+f" || attempt <= 2;
		},
	});
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler,
		exporters: (pipeline) => [
			pushExporter({ name: "otlp", pipeline, transport: otlp.transport }),
		],
	});
	const [exporter] = sdk.exporters;

	// When: six points are recorded, and the exporter catches up
	for (const name of ["a", "b", "c", "d", "e", "f"]) {
		sdk.metrics.send(metric({ name, value: 1 }));
	}
	await driveUntil({ scheduler, settles: exporter.caughtUp() });

	// Then: a+b+c shipped on its third attempt, after waits of 100ms and
	// 200ms, and d+e+f was given up after three more
	assertEquals(
		otlp.attempts,
		[
			"0 a+b+c",
			"100 a+b+c",
			"300 a+b+c",
			"300 d+e+f",
			"400 d+e+f",
			"600 d+e+f",
		],
		"each retry should wait twice as long as the last",
	);

	await sdk.shutdown();

	assertEquals(
		outcomes((await exporter.drained).settled),
		["shipped a+b+c @300", "gaveUp d+e+f @600"],
		"the exporter should report one batch shipped and one given up",
	);
});

Deno.test("a full queue drops batches, and the count comes back as a self-metric", async () => {
	// Given: a push exporter whose queue holds one batch, shipping to a
	// stalled collector, and a pull exporter on the same stream
	const scheduler = new VirtualScheduler();
	const stalled = stalledCollector();
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler,
		exporters: (pipeline) => [
			pushExporter({
				name: "otlp",
				pipeline,
				transport: stalled.transport,
				policy: { ...POLICY, capacity: 1 },
			}),
		],
	});
	const prometheus = pullExporter(sdk.telemetry);
	const [exporter] = sdk.exporters;

	// When: three full batches are recorded while the collector stalls,
	// then the collector recovers
	for (let i = 0; i < 9; i += 1) {
		sdk.metrics.send(metric({ name: `m${i}`, value: i }));
	}
	stalled.open();
	await driveUntil({ scheduler, settles: exporter.caughtUp() });

	// Then: the first batch shipped, the six points behind it were dropped,
	// and the count reached the pull exporter through the stream
	const scraped = prometheus.scrape();

	assert(
		scraped.includes(`${DROPPED}{exporter="otlp",service="checkout"} 6`),
		"the scrape should show the six dropped points",
	);

	await driveUntil({ scheduler, settles: sdk.shutdown() });

	const report = await exporter.drained;

	assertEquals(
		report.dropped,
		6,
		"the exporter should count six dropped points",
	);

	assertEquals(
		outcomes(report.settled),
		["shipped m0+m1+m2 @0", `shipped ${DROPPED} @0`],
		"the first batch should ship, then the self-metric, flushed by the shutdown",
	);
});

Deno.test("an exporter that panics ends alone, and the others export on", async () => {
	// Given: a quiet runtime; a strict exporter whose JSON encoder can't
	// take a bigint, a lenient one that can, and a pull exporter
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const scheduler = new VirtualScheduler();
	const strict = collector({ scheduler });
	const lenient = collector({ scheduler });
	const sdk = startSdk({
		panics,
		scheduler,
		exporters: (pipeline) => [
			pushExporter({ name: "strict", pipeline, transport: strict.transport }),
			pushExporter({
				name: "lenient",
				pipeline,
				transport: lenient.transport,
				encode: (record) => {
					return JSON.stringify(record, (_, value) => {
						return typeof value === "bigint" ? String(value) : value;
					});
				},
			}),
		],
	});
	const prometheus = pullExporter(sdk.telemetry);

	// When: a span with a bigint attribute is recorded between two metrics,
	// then the SDK shuts down
	sdk.metrics.send(metric({ name: "before", value: 1 }));
	sdk.spans.send(span({ name: "pay", attributes: { amount: 10n } }));
	sdk.metrics.send(metric({ name: "after", value: 2 }));
	const clean = await sdk.shutdown();

	// Then: the strict exporter shipped what it held before the panic and
	// ended panicked, the lenient one shipped all three, and the scrape saw
	// the metric after the panic
	const [strictExporter, lenientExporter] = sdk.exporters;
	const strictReport = await strictExporter.drained;
	const lenientReport = await lenientExporter.drained;

	assert(clean, "the shutdown should end cleanly despite the panic");

	assertEquals(
		strictReport.end,
		"panicked",
		"the strict exporter should end panicked",
	);

	assertEquals(
		strict.attempts,
		["0 before"],
		"the strict exporter should flush what it held before the panic",
	);

	assertEquals(
		lenient.attempts,
		["0 before+pay+after"],
		"the lenient exporter should ship every record",
	);

	assertEquals(
		lenientReport.end,
		"ended",
		"the lenient exporter should end cleanly",
	);

	assert(
		prometheus.scrape().includes('after{service="checkout"} 2'),
		"the pull exporter should hear the metric after the panic",
	);
});

Deno.test("a force flush ships every exporter's partial batch and resolves once shipped", async () => {
	// Given: two push exporters, each holding a partial batch
	const scheduler = new VirtualScheduler();
	const otlp = collector({ scheduler });
	const zipkin = collector({ scheduler });
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler,
		exporters: (pipeline) => [
			pushExporter({ name: "otlp", pipeline, transport: otlp.transport }),
			pushExporter({ name: "zipkin", pipeline, transport: zipkin.transport }),
		],
	});
	sdk.metrics.send(metric({ name: "a", value: 1 }));
	sdk.spans.send(span({ name: "pay" }));

	// When: the app forces a flush mid-run, before the batch timer fires
	await sdk.forceFlush();

	// Then: both exporters shipped the partial batch at 0ms, before the
	// flush resolved, and no batch timer was left waiting
	assertEquals(
		otlp.attempts,
		["0 a+pay"],
		"otlp should ship the partial batch",
	);

	assertEquals(zipkin.attempts, ["0 a+pay"], "zipkin should ship it too");

	assertEquals(
		scheduler.pending(),
		[],
		"the flush should leave no batch timer waiting",
	);

	await sdk.shutdown();
});

Deno.test("shutting down flushes every exporter and resolves once all have shipped", async () => {
	// Given: two push exporters, a slower one answering after a further
	// microtask, each holding a partial batch
	const scheduler = new VirtualScheduler();
	const otlp = collector({ scheduler });
	const zipkin = collector({ scheduler });
	const sdk = startSdk({
		panics: definePanicRuntime(),
		scheduler,
		exporters: (pipeline) => [
			pushExporter({ name: "otlp", pipeline, transport: otlp.transport }),
			pushExporter({
				name: "zipkin",
				pipeline,
				transport: async (batch) => {
					await Promise.resolve();
					return await zipkin.transport(batch);
				},
			}),
		],
	});
	for (const name of ["a", "b", "c", "d"]) {
		sdk.metrics.send(metric({ name, value: 1 }));
	}

	// When: the SDK shuts down
	const clean = await sdk.shutdown();

	// Then: by the time it resolved, both had shipped the full batch and
	// the flushed remainder, and the app's metric sender was refused after
	assert(clean, "the shutdown should end cleanly");

	assertEquals(
		otlp.attempts,
		["0 a+b+c", "0 d"],
		"otlp should ship everything",
	);

	assertEquals(
		zipkin.attempts,
		["0 a+b+c", "0 d"],
		"zipkin should ship everything",
	);

	assert(
		sdk.metrics.send(metric({ name: "late", value: 1 })).isErr(),
		"a metric after shutdown should be refused",
	);
});
