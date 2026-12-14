/**
 * A supervised log sink: a supervisor restarts a console sink when its
 * writer throws, and lets it go when the log stream ends. This is #324's
 * logging framework: it hears each sink's own end through
 * `subscription.ended`, so a failure is tied to the sink it came from,
 * with no lifetime cleanup reaching back for the status and no guessing in
 * the runtime-wide panic hook, which still reports the panic.
 *
 * Exercises `@sekhmet/nun`'s `Subscription.ended` and its main final
 * status, with `@sekhmet/panic`'s runtime hook.
 */

import { channel, type Receiver } from "@sekhmet/nun";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The line the first console writer can't write. */
const UNWRITABLE = "\u0007 bell";

/** Writes one line to a console, or throws when the console is broken. */
type Write = (line: string) => void;

/**
 * Subscribes a console sink to `logs`, restarting it with the next writer
 * from `writers` each time its writer throws, and recording each decision
 * in `restarts`. A restarted sink hears the lines sent after the restart.
 */
function supervise({
	logs,
	writers,
	restarts,
}: {
	readonly logs: Receiver<string>;
	readonly writers: Write[];
	readonly restarts: string[];
}): void {
	const write = writers.shift();
	if (write === undefined) {
		restarts.push("no writer left");
		return;
	}
	const sink = logs.subscribe((signal) => signal.inspect(write));
	sink.ended.whenDispatched((end) => {
		if (end.isEndedAnd((outcome) => outcome.isPanicked())) {
			restarts.push("restart console");
			supervise({ logs, writers, restarts });
			return;
		}
		restarts.push("console detached");
	});
}

Deno.test("a supervisor restarts a console sink whose writer throws, and lets it go when the logs end", () => {
	// Given: a log stream, a first writer that throws on a bell character,
	// a second that works, and a hook that records what it reports
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const { sender, receiver } = channel<string>({ panics });
	const written: string[] = [];
	const restarts: string[] = [];
	supervise({
		logs: receiver,
		writers: [
			(line) => {
				if (line === UNWRITABLE) throw new Error("console broke");
				written.push(`first: ${line}`);
			},
			(line) => void written.push(`second: ${line}`),
		],
		restarts,
	});

	// When: lines arrive, one the first console can't write, then the logs end
	sender.send("starting");
	sender.send(UNWRITABLE);
	sender.send("recovered");
	sender.done();

	// Then: the second console took over after the failure, the failed line
	// was lost with the first, and the end let the second go
	assertEquals(
		written,
		["first: starting", "second: recovered"],
		"the restarted console should write the lines after the failure",
	);

	assertEquals(
		restarts,
		["restart console", "console detached"],
		"the supervisor should restart on the panic and let go on the end",
	);

	assertEquals(
		reported.length === 1 && reported[0] instanceof Panic,
		true,
		"the hook should still report the panic, once",
	);
});
