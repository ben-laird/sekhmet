/**
 * Example client: a sketch of the circuit breaker (#103) as a machine.
 * `Closed(failures)` counts consecutive failures and trips to `Open(since)`;
 * `Open` refuses probes until the cooldown has passed, then moves to
 * `HalfOpen(trials)`, which admits one trial at a time. The clock, the trip
 * rule and the probe rule are parameters: no real timers.
 */

import { Enum, type Isolate, type Kinds, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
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

type Sent = Outcome<Result<Transition<Breaker>, Rejection<Breaker>>>;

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
type BreakerEventOf<K extends Kinds<BreakerEventVariants>> = enumMini.Enum<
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
	if (!enumMini.isolate(event, kind)) unreachable();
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
				const failures = enumMini.union(state) + 1;
				return Ok(trips(failures) ? Opened(clock()) : Closed(failures));
			},
		},
		Open: {
			probe: ({ state }) => {
				if (!probes({ since: enumMini.union(state), now: clock() })) {
					return Err("cooling down");
				}
				return Ok(HalfOpen(0));
			},
		},
		HalfOpen: {
			trial: ({ state }) => {
				if (enumMini.union(state) > 0) return Err("trial in flight");
				return Ok(HalfOpen(enumMini.union(state) + 1));
			},
			success: () => Ok(Closed(0)),
			failure: () => Ok(Opened(clock())),
		},
	};
}

/** What a test breaker is built with. */
interface BreakerOptions {
	/** The clock's time when the breaker is made, in milliseconds */
	readonly start: number;
	/** How many consecutive failures trip it */
	readonly threshold: number;
	/** How long it stays open before a probe is let through, in milliseconds */
	readonly cooldownMs: number;
}

function breaker({
	start,
	threshold,
	cooldownMs,
}: BreakerOptions): MachineWithWriter<Breaker> & {
	readonly advance: (ms: number) => void;
} {
	let time = start;
	const { machine, writer } = machineWithWriter<Breaker>({
		initial: Closed(0),
		table: breakerTable({
			trips: consecutiveFailures(threshold),
			probes: cooldown(cooldownMs),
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
	if (admitted.isErr()) return Err(admitted.unwrapErr());

	const result = await run();
	writer.send(result.isOk() ? success() : failure());
	return Ok(result);
}

/** Lets a call through: Closed always, Open as a trial once probed. */
async function admit({
	machine,
	writer,
}: MachineWithWriter<Breaker>): Promise<Result<void, Turnaway>> {
	const state = machine.state();
	if (enumMini.isolate(state, "Closed")) return Ok(undefined);
	if (enumMini.isolate(state, "Open")) {
		const probed = await writer.sendFrom({ state, event: probe() }).wait();
		if (probed.unwrap().isErr()) return Err("open");
	}
	const now = machine.state();
	if (!enumMini.isolate(now, "HalfOpen")) return Err("open");
	const admitted = await writer.sendFrom({ state: now, event: trial() }).wait();
	if (admitted.unwrap().isErr()) return Err("trial in flight");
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
	const now = writer.send(event).value();

	assert(now.isSome(), "the breaker's handlers are synchronous");
	return now.unwrap();
}

function rejection(outcome: Sent): Rejection<Breaker> {
	assert(
		outcome.unwrap().isErr(),
		"the breaker should have rejected the event",
	);
	return outcome.unwrap().unwrapErr();
}

Deno.test("Closed trips to Open after three consecutive failures", () => {
	// Given: a closed breaker that failed twice, then succeeded
	/** The clock's time when the breaker is made, and so when it trips. */
	const START = 1_000;

	/** How many consecutive failures trip the breaker. */
	const THRESHOLD = 3;

	const { machine, writer } = breaker({
		start: START,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: success() });

	// When: it fails three times in a row
	sendNow({ writer, event: failure() });
	sendNow({ writer, event: failure() });

	assertEquals(
		machine.state(),
		Closed(THRESHOLD - 1),
		"a failure short of the threshold should leave it closed, counting",
	);
	sendNow({ writer, event: failure() });

	// Then: it is open since the clock's time
	assertEquals(
		machine.state(),
		Opened(START),
		"the threshold-th consecutive failure should open it at the clock's time",
	);
});

Deno.test("Open refuses a probe until the cooldown has passed", () => {
	// Given: an open breaker
	/** How many consecutive failures trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker stays open before a probe goes through. */
	const COOLDOWN_MS = 500;

	const { machine, writer, advance } = breaker({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});
	for (let i = 0; i < THRESHOLD; i++) sendNow({ writer, event: failure() });

	// When: it is probed too soon
	advance(COOLDOWN_MS - 1);
	const early = rejection(sendNow({ writer, event: probe() }));

	// Then: the probe is refused, naming why
	assert(
		early.isRefusedAnd(({ refusal }) => refusal === "cooling down"),
		"a probe before the cooldown should be refused as cooling down",
	);

	// When: it is probed once the cooldown has passed
	advance(1);
	sendNow({ writer, event: probe() });

	// Then: it is half open, with no trial yet
	assertEquals(
		machine.state(),
		HalfOpen(0),
		"a probe once the cooldown has passed should half-open it",
	);
});

Deno.test("Open has no handler for a call's success or failure", () => {
	// Given: an open breaker
	/** How many consecutive failures trip the breaker. */
	const THRESHOLD = 3;

	const { writer } = breaker({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: 500,
	});
	for (let i = 0; i < THRESHOLD; i++) sendNow({ writer, event: failure() });

	// When: a success is reported, as a call that slipped through would
	const reported = rejection(sendNow({ writer, event: success() }));

	// Then: it is Unhandled, naming the state that rejected it
	assert(
		reported.isUnhandled(),
		"an open breaker should leave a success Unhandled",
	);

	assertEquals(
		enumMini.unionKinds(reported.rejectedState()),
		"Open",
		"the rejection should name the Open state",
	);
});

Deno.test("HalfOpen admits one trial at a time, and its result decides", async (t) => {
	// Given: a half-open breaker
	/** The clock's time when the breaker is made, and so when it trips. */
	const START = 1_000;

	/** How many consecutive failures trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker stays open before a probe goes through. */
	const COOLDOWN_MS = 500;

	/** How long the failing trial runs. */
	const TRIAL_MS = 10;

	const { machine, writer, advance } = breaker({
		start: START,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});
	for (let i = 0; i < THRESHOLD; i++) sendNow({ writer, event: failure() });
	advance(COOLDOWN_MS);
	sendNow({ writer, event: probe() });

	// When: two trials ask to run
	const first = sendNow({ writer, event: trial() });
	const second = rejection(sendNow({ writer, event: trial() }));

	// Then: the first is admitted and the second refused
	await t.step("one trial at a time", () => {
		assert(first.unwrap().isOk(), "the first trial should be admitted");

		assert(
			second.isRefusedAnd(({ refusal }) => refusal === "trial in flight"),
			"a second trial should be refused while the first is in flight",
		);
	});

	// When: the trial fails
	advance(TRIAL_MS);
	sendNow({ writer, event: failure() });

	// Then: the breaker reopens, from the trial's time
	await t.step("a failed trial reopens it", () => {
		assertEquals(
			machine.state(),
			Opened(START + COOLDOWN_MS + TRIAL_MS),
			"a failed trial should reopen it at the time the trial failed",
		);
	});

	// When: a later trial succeeds
	advance(COOLDOWN_MS);
	sendNow({ writer, event: probe() });
	sendNow({ writer, event: trial() });
	sendNow({ writer, event: success() });

	// Then: the breaker closes
	await t.step("a successful trial closes it", () => {
		assertEquals(
			machine.state(),
			Closed(0),
			"a successful trial should close it with no failures counted",
		);
	});
});

Deno.test("a guarded call is refused while open and runs as a trial after", async (t) => {
	// Given: a breaker over a dependency that fails three times
	/** How many consecutive failures trip the breaker. */
	const THRESHOLD = 3;

	/** How long the breaker stays open before a probe goes through. */
	const COOLDOWN_MS = 500;

	/** What the dependency answers once it is healthy. */
	const REPLY = "pong";

	const { machine, writer, advance } = breaker({
		start: 1_000,
		threshold: THRESHOLD,
		cooldownMs: COOLDOWN_MS,
	});
	let healthy = false;
	let calls = 0;
	const run = (): Promise<Result<string, unknown>> => {
		calls += 1;
		return Promise.resolve(healthy ? Ok(REPLY) : Err("timeout"));
	};
	for (let i = 0; i < THRESHOLD; i++) await guarded({ machine, writer, run });

	// When: it is called while open
	const refused = await guarded({ machine, writer, run });

	// Then: the call never reached the dependency
	await t.step("refused at once while open", () => {
		assertEquals(
			refused,
			Err("open"),
			"a call while open should be turned away as open",
		);

		assertEquals(
			calls,
			THRESHOLD,
			"the turned-away call should never reach the dependency",
		);
	});

	// When: the dependency recovers and the cooldown passes
	healthy = true;
	advance(COOLDOWN_MS);
	const probed = await guarded({ machine, writer, run });

	// Then: the call ran as the trial, and closed the breaker
	await t.step("the trial closes it", () => {
		assertEquals(
			probed,
			Ok(Ok(REPLY)),
			"the call after the cooldown should run as the trial",
		);

		assertEquals(
			machine.state(),
			Closed(0),
			"the successful trial should close the breaker",
		);
	});
});
