/**
 * A feedback loop at shutdown. A telemetry SDK merges metrics and spans
 * with its exporters' own self-metrics, a stream the merge's consumer
 * writes to. Were the self-metrics an ordinary arm, the merge would end
 * only once they did, and they end only once the exporter has drained,
 * after the merge ends: shutdown would hang, or, with the self-metrics
 * sender adopted, its last values would be refused. As a secondary arm,
 * the self-metrics can't hold the merge open: it ends when metrics and
 * spans do, and lets the self-metrics go (#340).
 *
 * An exporter that handles each value synchronously sends its self-metric
 * while the merge still hears it, so every one is exported. An async
 * exporter's self-metric for a value it is still draining comes after the
 * merge has ended, reaches nobody, and is dropped, as an SDK drops what
 * comes after its final flush.
 *
 * Exercises `@sekhmet/nun`'s `merge` with a secondary arm, `subscribe`
 * and `values()`, with `@sekhmet/lifetime`'s `adopt`, `defer` and `end`.
 */

import { Lifetime } from "@sekhmet/lifetime";
import { type Channel, channel, type Receiver } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** Why the app ends. */
type AppEnd = "shutdown";

/** The cause every scenario ends the app with. */
const SHUTDOWN: AppEnd = "shutdown";

/** The metric the app records just before it shuts down. */
const LAST_METRIC = "metric: requests=1";

/** The span the app records just before it shuts down. */
const LAST_SPAN = "span: GET /";

/** The self-metric an exporter sends for each value it exported. */
function selfMetricFor(exported: string): string {
	return `self: exported ${exported}`;
}

/** Whether a value is one of the exporter's own self-metrics. */
function isSelfMetric(value: string): boolean {
	return value.startsWith("self: ");
}

/** A running SDK: the app's lifetime and the three streams it merges. */
function startSdk(): {
	readonly app: Lifetime<undefined, AppEnd>;
	readonly metrics: Channel<string>;
	readonly spans: Channel<string>;
	readonly selfMetrics: Channel<string>;
} {
	const panics = definePanicRuntime();
	return {
		app: new Lifetime<undefined, AppEnd>({ value: undefined, panics }),
		metrics: channel<string>({ panics }),
		spans: channel<string>({ panics }),
		selfMetrics: channel<string>({ panics }),
	};
}

Deno.test("a sync exporter's self-metrics are a secondary arm: shutdown finishes, every one exported", async () => {
	// Given: an SDK merging metrics and spans, with self-metrics as a
	// secondary arm, and an exporter that sends a self-metric for each
	// value it exports, synchronously
	const { app, metrics, spans, selfMetrics } = startSdk();
	const merged = metrics.receiver.merge([
		spans.receiver,
		{ input: selfMetrics.receiver, mode: "secondary" },
	]);
	const exported: string[] = [];
	merged.subscribe((signal) => {
		if (!signal.isNext()) return;
		const value = signal.unwrap();
		exported.push(value);
		if (!isSelfMetric(value)) selfMetrics.sender.send(selfMetricFor(value));
	});
	// Every sender is the app's, the self-metrics one included
	app.adopt({ child: selfMetrics.sender.lifetime(), fromParent: () => {} });
	app.adopt({ child: metrics.sender.lifetime(), fromParent: () => {} });
	app.adopt({ child: spans.sender.lifetime(), fromParent: () => {} });

	// When: the app records one metric and one span, then shuts down
	metrics.sender.send(LAST_METRIC);
	spans.sender.send(LAST_SPAN);
	const report = await app.end(SHUTDOWN).wait();

	// Then: shutdown finished, and every value and its self-metric was exported
	assert(report.isOk(), "shutdown should finish with an Ok report");

	assertEquals(
		exported,
		[
			LAST_METRIC,
			selfMetricFor(LAST_METRIC),
			LAST_SPAN,
			selfMetricFor(LAST_SPAN),
		],
		"the exporter should have exported every value and self-metric",
	);
});

/** An async exporter: a `for await` loop that ships, then reports. */
function startAsyncExporter({
	merged,
	report,
}: {
	readonly merged: Receiver<string>;
	readonly report: (selfMetric: string) => boolean;
}): {
	readonly exported: readonly string[];
	readonly accepted: readonly boolean[];
	readonly done: Promise<void>;
} {
	const exported: string[] = [];
	const accepted: boolean[] = [];
	const iterator = merged.values();
	const done = (async () => {
		for await (const value of iterator) {
			exported.push(value);
			// Shipping takes a turn of the event loop's microtasks
			await Promise.resolve();
			if (!isSelfMetric(value)) accepted.push(report(selfMetricFor(value)));
		}
	})();
	return { exported, accepted, done };
}

Deno.test("an async exporter's drain-time self-metric comes after the merge ended: dropped", async () => {
	// Given: an SDK merging spans with self-metrics as a secondary arm, an
	// async exporter reading it, and the exporter's wait hung on the spans
	// sender's lifetime (R17)
	const { app, spans, selfMetrics } = startSdk();
	const merged = spans.receiver.merge([
		{ input: selfMetrics.receiver, mode: "secondary" },
	]);
	const exporter = startAsyncExporter({
		merged,
		report: (selfMetric) => selfMetrics.sender.send(selfMetric).isOk(),
	});
	spans.sender.lifetime().defer(async () => void (await exporter.done));
	app.adopt({ child: selfMetrics.sender.lifetime(), fromParent: () => {} });
	app.adopt({ child: spans.sender.lifetime(), fromParent: () => {} });

	// When: the app records a span, then shuts down before the exporter
	// has shipped it
	spans.sender.send(LAST_SPAN);
	const report = await app.end(SHUTDOWN).wait();

	// Then: shutdown finished and the span was exported, but its
	// self-metric was sent after the merge let the arm go: the send was
	// accepted, since the arm itself was never closed, and nobody heard it
	assert(report.isOk(), "shutdown should finish with an Ok report");

	assertEquals(
		exporter.exported,
		[LAST_SPAN],
		"the exporter should have exported the span, but not its self-metric",
	);

	assertEquals(
		exporter.accepted,
		[true],
		"the late self-metric's send should be accepted, then dropped",
	);
});
