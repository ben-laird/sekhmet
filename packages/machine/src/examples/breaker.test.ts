/**
 * Example client: a sketch of the circuit breaker (#103) as a machine.
 * `Closed(failures)` counts consecutive failures and trips to `Open(since)`;
 * `Open` refuses probes until the cooldown has passed, then moves to
 * `HalfOpen(trials)`, which admits one trial at a time. The clock, the trip
 * rule and the probe rule are parameters: no real timers.
 */

import {
	Enum,
	type Isolate,
	isolate,
	type Kinds,
	type Split,
	union,
	unionKinds,
} from "@sekhmet/enum/core/mini";
import { isSome, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
import {
	Err,
	isErr as isResultErr,
	isOk as isResultOk,
	Ok,
	type Result,
	unwrapErr as unwrapResultErr,
} from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import { value, wait } from "@sekhmet/vow/mini";
import { unreachable } from "@sekhmet/workflow/unreachable";
import { assert, assertEquals } from "@std/assert";
import {
	type Event,
	type MachineWithWriter,
	machineWithWriter,
	type Rejection,
	type Spec,
	type Table,
	type Transition,
	type Writer,
} from "@/mod.ts";

type Sent = Outcome<Transition<Breaker>, Rejection<Breaker>, unknown>;

type BreakerStateVariants = Split<{
	Closed: [failures: number];
	Open: [since: number];
	HalfOpen: [trials: number];
}>;
type BreakerEventVariants = Split<{
	success: [];
	failure: [];
	probe: [];
	trial: [];
}>;
type BreakerRefusal = "cooling down" | "trial in flight";
type Breaker = Spec<
	BreakerStateVariants,
	BreakerEventVariants,
	{
		Closed: "success" | "failure";
		Open: "probe";
		HalfOpen: "trial" | "success" | "failure";
	},
	BreakerRefusal
>;

/** Should Closed, with this many consecutive failures, trip to Open? */
type TripRule = (failures: number) => boolean;
/** Should Open, opened at `since`, let a trial through at `now`? */
type ProbeRule = (window: {
	readonly since: number;
	readonly now: number;
}) => boolean;
/** The current time, in milliseconds. */
type Clock = () => number;

/** The breaker's states: an ordinary enum, with a constructor per variant. */
class BreakerState extends Enum<BreakerStateVariants> {}
const Closed = (failures: number): BreakerState => {
	return new BreakerState("Closed", failures);
};
const Opened = (since: number): BreakerState => {
	return new BreakerState("Open", since);
};
const HalfOpen = (trials: number): BreakerState => {
	return new BreakerState("HalfOpen", trials);
};

/**
 * The breaker's events: an ordinary enum, whose constructors return their
 * own variant, so they fit `sendFrom` from a narrowed snapshot.
 */
class BreakerEvent extends Enum<BreakerEventVariants> {}
type BreakerEventOf<K extends Kinds<BreakerEventVariants>> = Enum<
	Isolate<BreakerEventVariants, K>
> &
	BreakerEvent;
// {}
function narrowed<K extends Kinds<BreakerEventVariants>>({
	kind,
	event,
}: {
	readonly kind: K;
	readonly event: BreakerEvent;
}): BreakerEventOf<K> {
	if (!isolate(event, kind)) unreachable();
	return event;
}
const success = (): BreakerEventOf<"success"> => {
	return narrowed({ kind: "success", event: new BreakerEvent("success") });
};
const failure = (): BreakerEventOf<"failure"> => {
	return narrowed({ kind: "failure", event: new BreakerEvent("failure") });
};
const probe = (): BreakerEventOf<"probe"> => {
	return narrowed({ kind: "probe", event: new BreakerEvent("probe") });
};
const trial = (): BreakerEventOf<"trial"> => {
	return narrowed({ kind: "trial", event: new BreakerEvent("trial") });
};

function consecutiveFailures(threshold: number): TripRule {
	return (failures) => failures >= threshold;
}

function cooldown(ms: number): ProbeRule {
	return ({ since, now }) => now - since >= ms;
}

function breakerTable({
	trips,
	probes,
	clock,
}: {
	readonly trips: TripRule;
	readonly probes: ProbeRule;
	readonly clock: Clock;
}): Table<Breaker> {
	return {
		Closed: {
			success: () => Ok(Closed(0)),
			failure: ({ state }) => {
				const failures = union(state) + 1;
				return Ok(trips(failures) ? Opened(clock()) : Closed(failures));
			},
		},
		Open: {
			probe: ({ state }) => {
				if (!probes({ since: union(state), now: clock() })) {
					return Err("cooling down");
				}
				return Ok(HalfOpen(0));
			},
		},
		HalfOpen: {
			trial: ({ state }) => {
				if (union(state) > 0) return Err("trial in flight");
				return Ok(HalfOpen(union(state) + 1));
			},
			success: () => Ok(Closed(0)),
			failure: () => Ok(Opened(clock())),
		},
	};
}

function breaker(): MachineWithWriter<Breaker> & {
	readonly advance: (ms: number) => void;
} {
	let time = 1_000;
	const { machine, writer } = machineWithWriter<Breaker>({
		initial: Closed(0),
		table: breakerTable({
			trips: consecutiveFailures(3),
			probes: cooldown(500),
			clock: () => time,
		}),
		panics: definePanicRuntime(),
	});
	return {
		machine,
		writer,
		advance: (ms) => {
			time += ms;
		},
	};
}

/** Why a guarded call was turned away without running. */
type Turnaway = "open" | "trial in flight";

/**
 * Runs `run` through the breaker: turned away at once while it is open, or
 * while a half-open trial is in flight; otherwise its success or failure is
 * sent.
 */
async function guarded<T>({
	machine,
	writer,
	run,
}: MachineWithWriter<Breaker> & {
	readonly run: () => Promise<Result<T, unknown>>;
}): Promise<Result<Result<T, unknown>, Turnaway>> {
	const admitted = await admit({ machine, writer });
	if (isResultErr(admitted)) return Err(unwrapResultErr(admitted));

	const result = await run();
	writer.send(isResultOk(result) ? success() : failure());
	return Ok(result);
}

/** Lets a call through: Closed always, Open as a trial once probed. */
async function admit({
	machine,
	writer,
}: MachineWithWriter<Breaker>): Promise<Result<void, Turnaway>> {
	const state = machine.state();
	if (isolate(state, "Closed")) return Ok(undefined);
	if (isolate(state, "Open")) {
		const probed = await wait(writer.sendFrom({ state, event: probe() }));
		if (probed.isErr()) return Err("open");
	}
	const now = machine.state();
	if (!isolate(now, "HalfOpen")) return Err("open");
	const admitted = await wait(writer.sendFrom({ state: now, event: trial() }));
	if (admitted.isErr()) return Err("trial in flight");
	return Ok(undefined);
}

/** Sends `event` and reads the outcome: the breaker's handlers are sync. */
function sendNow({
	writer,
	event,
}: {
	readonly writer: Writer<Breaker>;
	readonly event: Event<Breaker>;
}): Sent {
	const now = value(writer.send(event));

	assert(isSome(now), "the breaker's handlers are synchronous");
	return unwrapOption(now);
}

function rejection(outcome: Sent): Rejection<Breaker> {
	assert(outcome.isErr());
	return outcome.unwrapErr();
}

Deno.test("Closed trips to Open after three consecutive failures", () => {
	// Given: a closed breaker that failed twice, then succeeded
	const { machine, writer } = breaker();
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: success() });

	// When: it fails three times in a row
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: failure() });

	assertEquals(machine.state(), Closed(2));
	sendNow({ writer, event: failure() });

	// Then: it is open since the clock's time
	assertEquals(machine.state(), Opened(1_000));
});

Deno.test("Open refuses a probe until the cooldown has passed", () => {
	// Given: an open breaker
	const { machine, writer, advance } = breaker();
	for (let i = 0; i < 3; i++) sendNow({ writer, event: failure() });

	// When: it is probed too soon
	advance(499);
	const early = rejection(sendNow({ writer, event: probe() }));

	// Then: the probe is refused, naming why
	assert(early.isRefusedAnd(({ refusal }) => refusal === "cooling down"));

	// When: it is probed once the cooldown has passed
	advance(1);
	sendNow({ writer, event: probe() });

	// Then: it is half open, with no trial yet
	assertEquals(machine.state(), HalfOpen(0));
});

Deno.test("Open has no handler for a call's success or failure", () => {
	// Given: an open breaker
	const { writer } = breaker();
	for (let i = 0; i < 3; i++) sendNow({ writer, event: failure() });

	// When: a success is reported, as a call that slipped through would
	const reported = rejection(sendNow({ writer, event: success() }));

	// Then: it is Unhandled, naming the state that rejected it
	assert(reported.isUnhandled());

	assertEquals(unionKinds(reported.rejectedState()), "Open");
});

Deno.test("HalfOpen admits one trial at a time, and its result decides", async (t) => {
	// Given: a half-open breaker
	const { machine, writer, advance } = breaker();
	for (let i = 0; i < 3; i++) sendNow({ writer, event: failure() });
	advance(500);
	sendNow({ writer, event: probe() });

	// When: two trials ask to run
	const first = sendNow({ writer, event: trial() });
	const second = rejection(sendNow({ writer, event: trial() }));

	// Then: the first is admitted and the second refused
	await t.step("one trial at a time", () => {
		assert(first.isOk());

		assert(second.isRefusedAnd(({ refusal }) => refusal === "trial in flight"));
	});

	// When: the trial fails
	advance(10);
	sendNow({ writer, event: failure() });

	// Then: the breaker reopens, from the trial's time
	await t.step("a failed trial reopens it", () => {
		assertEquals(machine.state(), Opened(1_510));
	});

	// When: a later trial succeeds
	advance(500);
	sendNow({ writer, event: probe() });
	sendNow({ writer, event: trial() });
	sendNow({ writer, event: success() });

	// Then: the breaker closes
	await t.step("a successful trial closes it", () => {
		assertEquals(machine.state(), Closed(0));
	});
});

Deno.test("a guarded call is refused while open and runs as a trial after", async (t) => {
	// Given: a breaker over a dependency that fails three times
	const { machine, writer, advance } = breaker();
	let healthy = false;
	let calls = 0;
	const run = (): Promise<Result<string, unknown>> => {
		calls += 1;
		return Promise.resolve(healthy ? Ok("pong") : Err("timeout"));
	};
	for (let i = 0; i < 3; i++) await guarded({ machine, writer, run });

	// When: it is called while open
	const refused = await guarded({ machine, writer, run });

	// Then: the call never reached the dependency
	await t.step("refused at once while open", () => {
		assertEquals(refused, Err("open"));

		assertEquals(calls, 3);
	});

	// When: the dependency recovers and the cooldown passes
	healthy = true;
	advance(500);
	const probed = await guarded({ machine, writer, run });

	// Then: the call ran as the trial, and closed the breaker
	await t.step("the trial closes it", () => {
		assertEquals(probed, Ok(Ok("pong")));

		assertEquals(machine.state(), Closed(0));
	});
});
