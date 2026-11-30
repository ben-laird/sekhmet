import { Enum, type Split } from "@sekhmet/enum/core";
import * as mini from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import { type Machine, machineWithWriter, type Spec } from "@sekhmet/machine";
import type { PanicBoundary } from "@sekhmet/panic";
import { Panicked } from "@sekhmet/panic/outcome";
import { isUnreachablePanic, unreachable } from "@sekhmet/workflow/unreachable";
import { assert, assertEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** The transports a connection knows how to close. */
type Transport = "tcp" | "tls";

/** A connection's states. */
type ConnectionStateVariants = Split<{
	Connected: [transport: Transport];
	Closed: [];
}>;

/** A connection's events. */
type ConnectionEventVariants = Split<{ close: [] }>;

/** A connection: `Connected` accepts `close`, and `Closed` is terminal. */
type Connection = Spec<
	ConnectionStateVariants,
	ConnectionEventVariants,
	{ Connected: "close"; Closed: never }
>;
// {}

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/**
 * A connection machine whose `close` handler switches over its transport,
 * every case handled, and calls `unreachable` for a transport the types rule
 * out. The transport comes from untyped config, so one can slip through.
 * The machine hands out mini snapshots, so they are read with mini functions.
 */
function connection({
	transport,
	panics,
}: {
	readonly transport: Transport;
	readonly panics: PanicBoundary;
}) {
	return machineWithWriter<Connection>({
		initial: new Enum("Connected", transport),
		table: {
			Connected: {
				close: ({ state }) => {
					const using = mini.union(state);
					switch (using) {
						case "tcp":
						case "tls":
							return Ok(new Enum("Closed"));
						default:
							return unreachable({ value: using });
					}
				},
			},
			Closed: {},
		},
		panics,
	});
}

/** The kind of state the machine holds now. */
function kindOf(machine: Machine<Connection>): string {
	return mini.unionKinds(machine.state());
}

Deno.test("a cleanup that ignores its send leaves a clean report, and the handler's panic is reported once", async () => {
	// Given: an app lifetime owning a connection machine whose transport,
	// read from untyped config, is one its close handler rules out, and a
	// cleanup that sends close and ignores the send
	/** Config with a transport the connection's types rule out. */
	const CONFIG = '{ "transport": "quic" }';

	/** The cause the app ends with. */
	const SHUTDOWN: AppCause = "shutdown";

	const { panics, reported } = recordingPanicRuntime();
	const { transport } = JSON.parse(CONFIG);
	const { machine, writer } = connection({ transport, panics });
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	app.defer(() => void writer.send(new Enum("close")));

	// When: the app ends
	const report = await app.end(SHUTDOWN).wait();

	// Then: the handler's unreachable panic was reported once, the machine
	// stayed where it was, and the app's teardown is clean
	assertEquals(
		reported.length,
		1,
		"the handler's panic should be reported once",
	);

	assert(
		isUnreachablePanic(reported[0]),
		"the reported panic should be the handler's unreachable",
	);

	assertEquals(
		kindOf(machine),
		"Connected",
		"a panicking handler should leave the machine where it was",
	);

	assert(
		report.isOk(),
		"a cleanup that ignores its send should leave the report Ok",
	);
});

Deno.test("a cleanup that unwraps its send fails the report with the handler's panic, reported once", async () => {
	// Given: an app lifetime owning a connection machine whose transport,
	// read from untyped config, is one its close handler rules out, and a
	// cleanup that sends close and unwraps the send
	/** Config with a transport the connection's types rule out. */
	const CONFIG = '{ "transport": "quic" }';

	/** The cause the app ends with. */
	const SHUTDOWN: AppCause = "shutdown";

	const { panics, reported } = recordingPanicRuntime();
	const { transport } = JSON.parse(CONFIG);
	const { machine, writer } = connection({ transport, panics });
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const sent: unknown[] = [];
	app.defer(async () => {
		const outcome = await writer.send(new Enum("close")).wait();
		sent.push(outcome);
		outcome.unwrap();
	});

	// When: the app ends
	const report = await app.end(SHUTDOWN).wait();
	const [payload] = reported;

	// Then: the send settled Panicked with the handler's unreachable panic,
	// reported once, though the cleanup rethrew it through the same runtime
	assert(
		isUnreachablePanic(payload),
		"the reported panic should be the handler's unreachable",
	);

	assertEquals(
		sent,
		[Panicked(payload)],
		"the send should settle Panicked with the handler's panic",
	);

	assertEquals(
		reported.length,
		1,
		"the rethrown panic should not be reported again",
	);

	// Then: the report fails with the cause and that same panic
	assert(
		report.isErr(),
		"a cleanup that unwraps a panicked send should fail the report",
	);

	assertEquals(
		report.unwrapErr(),
		{ cause: SHUTDOWN, panics: [payload] },
		"the report should hold the cause and the handler's own panic",
	);

	assertEquals(
		kindOf(machine),
		"Connected",
		"a panicking handler should leave the machine where it was",
	);
});
