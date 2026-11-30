import {
	Enum,
	isolate,
	type Split,
	union,
	unionKinds,
} from "@sekhmet/enum/core/mini";
import { isSome, unwrap as unwrapOption } from "@sekhmet/enum/option/mini";
import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, isPanicHookFailure } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	isErr,
	isOk,
	isPanicked,
	unwrap,
	unwrapErr,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { Vow as MainVow } from "@sekhmet/vow";
import {
	isPending,
	map,
	type Vow,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import {
	type EventOf,
	type MachineWithWriter,
	machineWithWriter,
	Rejection,
	type Spec,
	type State,
	type Table,
	type Transition,
} from "@/mod.ts";

type DoorStates = Split<{
	Open: [];
	Closed: [];
	Locked: [code: number];
	Broken: [];
}>;
type DoorEvents = Split<{
	open: [];
	close: [];
	lock: [code: number];
	unlock: [code: number];
	smash: [];
}>;
type Door = Spec<
	DoorStates,
	DoorEvents,
	{
		Open: "close";
		Closed: "open" | "lock" | "smash";
		Locked: "unlock";
		Broken: never;
	},
	"wrong code"
>;

const Open = (): State<Door> => new Enum("Open");
const Closed = (): State<Door> => new Enum("Closed");
const Locked = (code: number): State<Door> => new Enum("Locked", code);
const open = (): EventOf<Door, "open"> => new Enum("open");
const close = (): EventOf<Door, "close"> => new Enum("close");
const lock = (code: number): EventOf<Door, "lock"> => new Enum("lock", code);
const unlock = (code: number): EventOf<Door, "unlock"> =>
	new Enum("unlock", code);
const smash = (): EventOf<Door, "smash"> => new Enum("smash");

const DOOR: Table<Door> = {
	Open: { close: () => Ok(Closed()) },
	Closed: {
		open: () => Ok(Open()),
		lock: ({ event }) => Ok(Locked(union(event))),
		smash: () => Ok(new Enum("Broken")),
	},
	Locked: {
		unlock: ({ state, event }) => {
			if (union(state) !== union(event)) return Err("wrong code");
			return Ok(Closed());
		},
	},
	Broken: {},
};

type Sent = Outcome<Transition<Door>, Rejection<Door>, unknown>;

function quietPanics(): {
	readonly panics: ReturnType<typeof definePanicRuntime>;
	readonly reported: unknown[];
} {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
	});
	return { panics, reported };
}

function door(initial: State<Door> = Closed()): MachineWithWriter<Door> {
	return machineWithWriter<Door>({
		initial,
		table: DOOR,
		panics: quietPanics().panics,
	});
}

function settledNow<T>(sending: Vow<T>): T {
	const now = value(sending);

	assert(isSome(now), "the send should have settled synchronously");
	return unwrapOption(now);
}

function rejectionKind(sent: Sent): string {
	assert(isErr(sent));
	return unionKinds(unwrapErr(sent));
}

Deno.test("an accepted event replaces the snapshot", async (t) => {
	// Given: a closed door and its snapshot
	const { machine, writer } = door();
	const before = machine.state();

	// When: it is opened
	const sent = settledNow(writer.send(open()));

	// Then: the send settled with the transition, at once
	await t.step("the transition names where it went from and to", () => {
		assert(isOk(sent));
		const { from, event, to } = unwrap(sent);

		assertStrictEquals(from, before);

		assertEquals(unionKinds(event), "open");

		assertStrictEquals(to, machine.state());
	});

	await t.step("the old snapshot is unchanged", () => {
		assertEquals(unionKinds(before), "Closed");

		assertEquals(unionKinds(machine.state()), "Open");
	});
});

Deno.test("a send settles with a main Outcome, and a rejection is a main Rejection", async (t) => {
	// Given: a closed door
	const { writer } = door();

	// When: it is opened, then opened again
	const moved = settledNow(writer.send(open()));
	const rejected = settledNow(writer.send(open()));

	// Then: both are main Outcomes, so their methods are at hand
	await t.step("a transition is a main Ok", () => {
		assert(moved instanceof Outcome);

		assertEquals(unionKinds(moved.unwrap().to), "Open");
	});
	await t.step("a rejection is a main Err of a main Rejection", () => {
		assert(rejected instanceof Outcome);
		const rejection = rejected.unwrapErr();

		assert(rejection instanceof Rejection);

		assert(rejection.isUnhandled());

		assertEquals(unionKinds(rejection.rejectedEvent()), "open");
	});
});

Deno.test("a send is a main Vow, settled or in flight", async (t) => {
	// Given: a closed door, and one whose open handler waits
	const { writer } = door();
	let finish = (): void => {};
	const gate = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const slow = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				open: async () => {
					await gate;
					return Ok(Open());
				},
			},
		},
		panics: quietPanics().panics,
	});

	// When: each is opened
	const now = writer.send(open());
	const later = slow.writer.send(open());

	// Then: both are main Vows, so their methods are at hand
	await t.step("a settled send is a main Vow of a main Some", () => {
		assert(now instanceof MainVow);

		assert(now.value().unwrap().isOk());
	});
	await t.step("a send in flight is a main Vow until it settles", async () => {
		assert(later instanceof MainVow);

		assert(later.value().isNone());
		finish();

		assert((await later.wait()).isOk());
	});
});

Deno.test("a narrowed snapshot stays narrowed after a send", () => {
	// Given: a locked door's snapshot, narrowed
	const { machine, writer } = door(Locked(1234));
	const snapshot = machine.state();

	assert(isolate(snapshot, "Locked"));

	// When: the door is unlocked
	writer.send(unlock(1234));

	// Then: the narrowed snapshot still holds what it was narrowed to
	const code: number = union(snapshot);

	assertEquals(code, 1234);

	assertEquals(unionKinds(machine.state()), "Closed");
});

Deno.test("an event the state has no handler for is Unhandled", () => {
	// Given: an open door
	const { machine, writer } = door(Open());

	// When: it is opened again
	const sent = settledNow(writer.send(open()));

	// Then: the rejection names the state and the event; nothing moved
	assert(isErr(sent));
	const rejection = unwrapErr(sent);

	assert(isolate(rejection, "Unhandled"));
	const { state, event } = union(rejection);

	assertEquals([unionKinds(state), unionKinds(event)], ["Open", "open"]);

	assertEquals(unionKinds(machine.state()), "Open");
});

Deno.test("a handler's Err is Refused, with its refusal", () => {
	// Given: a door locked with 1234
	const { machine, writer } = door(Locked(1234));

	// When: it is unlocked with the wrong code
	const sent = settledNow(writer.send(unlock(1)));

	// Then: it is refused, and still locked
	assert(isErr(sent));
	const rejection = unwrapErr(sent);

	assert(isolate(rejection, "Refused"));

	assertEquals(union(rejection).refusal, "wrong code");

	assertEquals(unionKinds(machine.state()), "Locked");
});

Deno.test("a terminal state rejects every event", () => {
	// Given: a closed door
	const { machine, writer } = door();

	assert(!machine.isTerminal());

	// When: it is smashed
	writer.send(smash());

	// Then: it is terminal, and every later event is Unhandled
	assert(machine.isTerminal());
	for (const event of [open(), close(), lock(1), unlock(1), smash()]) {
		assertEquals(rejectionKind(settledNow(writer.send(event))), "Unhandled");
	}
});

Deno.test("a handler that returns its own state is a self-transition", () => {
	// Given: a machine whose only handler keeps its state
	type Counter = Spec<Split<{ Idle: [] }>, Split<{ ping: [] }>>;
	const { machine, writer } = machineWithWriter<Counter>({
		initial: new Enum("Idle"),
		table: { Idle: { ping: ({ state }) => Ok(state) } },
		panics: quietPanics().panics,
	});
	const before = machine.state();

	// When: it is pinged
	const sent = value(writer.send(new Enum("ping")));

	// Then: it is a transition from the snapshot to itself
	assert(isSome(sent));
	const outcome = unwrapOption(sent);

	assert(isOk(outcome));

	assertStrictEquals(unwrap(outcome).from, before);

	assertStrictEquals(unwrap(outcome).to, before);
});

Deno.test("every transition moves the generation by one; a rejection or panic doesn't", async (t) => {
	// Given: a closed door whose smash handler throws, at generation 0
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				smash: () => {
					throw new Error("too sturdy");
				},
			},
		},
		panics: quietPanics().panics,
	});
	await t.step("a new machine is at generation 0", () => {
		assertEquals(machine.generation(), 0);
	});

	// When: it is locked, then sent a wrong code, an unhandled event and a smash
	const locked = settledNow(writer.send(lock(7)));
	const refused = settledNow(writer.send(unlock(1)));
	const unhandled = settledNow(writer.send(open()));

	// Then: the transition names both generations, and the rejections moved nothing
	await t.step("a transition names the generations it left and entered", () => {
		assert(isOk(locked));
		const { fromGeneration, toGeneration } = unwrap(locked);

		assertEquals([fromGeneration, toGeneration], [0, 1]);
	});
	await t.step("a rejection leaves the generation as it was", () => {
		assertEquals(rejectionKind(refused), "Refused");

		assertEquals(rejectionKind(unhandled), "Unhandled");

		assertEquals(machine.generation(), 1);
	});

	// When: it is unlocked, then the smash handler panics
	settledNow(writer.send(unlock(7)));
	const smashed = settledNow(writer.send(smash()));

	// Then: the unlock moved it to 2, and the panic left it there
	await t.step("a panic leaves the generation as it was", () => {
		assert(isPanicked(smashed));

		assertEquals(machine.generation(), 2);
	});
});

Deno.test("a self-transition moves the generation too", () => {
	// Given: a machine whose only handler keeps its state
	type Counter = Spec<Split<{ Idle: [] }>, Split<{ ping: [] }>>;
	const { machine, writer } = machineWithWriter<Counter>({
		initial: new Enum("Idle"),
		table: { Idle: { ping: ({ state }) => Ok(state) } },
		panics: quietPanics().panics,
	});

	// When: it is pinged twice
	writer.send(new Enum("ping"));
	const sent = value(writer.send(new Enum("ping")));

	// Then: each ping was a generation, though the snapshot never changed
	assert(isSome(sent));
	const second = unwrapOption(sent);

	assert(isOk(second));

	assertEquals(unwrap(second).fromGeneration, 1);

	assertEquals(unwrap(second).toGeneration, 2);

	assertEquals(machine.generation(), 2);
});

Deno.test("a handler sees the generation it handles at", () => {
	// Given: a machine whose handler records the generation it is given
	type Counter = Spec<Split<{ Idle: [] }>, Split<{ ping: [] }>>;
	const seen: number[] = [];
	const { machine, writer } = machineWithWriter<Counter>({
		initial: new Enum("Idle"),
		table: {
			Idle: {
				ping: ({ state, generation }) => {
					seen.push(generation);
					return Ok(state);
				},
			},
		},
		panics: quietPanics().panics,
	});

	// When: it is pinged three times
	const sent = [1, 2, 3].map(() => value(writer.send(new Enum("ping"))));

	// Then: each handler saw the generation its transition left
	assertEquals(seen, [0, 1, 2]);
	const left = sent.map((settled) => {
		assert(isSome(settled));
		const outcome = unwrapOption(settled);

		assert(isOk(outcome));
		return unwrap(outcome).fromGeneration;
	});

	assertEquals(left, seen);

	assertEquals(machine.generation(), 3);
});

Deno.test("an async transition moves the generation when it settles", async () => {
	// Given: a machine whose handler settles later
	type Slow = Spec<Split<{ A: []; B: [] }>, Split<{ go: [] }>>;
	const { vow, resolve } = vowWithResolver<void>();
	const { machine, writer } = machineWithWriter<Slow>({
		initial: new Enum("A"),
		table: {
			A: { go: () => wait(map(vow, () => Ok(new Enum("B")))) },
			B: { go: () => Ok(new Enum("A")) },
		},
		panics: quietPanics().panics,
	});

	// When: it is sent an event, and the handler is still in flight
	const sending = writer.send(new Enum("go"));

	// Then: the generation moves only once the handler settles
	assertEquals(machine.generation(), 0);
	resolve();
	await wait(sending);

	assertEquals(machine.generation(), 1);
});

Deno.test("events sent during an async handler wait their turn, in order", async (t) => {
	// Given: a door whose open handler waits for a signal
	let finish = (): void => {};
	const gate = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				open: async () => {
					await gate;
					return Ok(Open());
				},
			},
		},
		panics: quietPanics().panics,
	});

	// When: it is opened, then closed and opened again before the open lands
	const first = writer.send(open());
	const second = writer.send(close());
	const third = writer.send(open());

	// Then: nothing has moved while the handler is in flight
	await t.step("the machine is busy and still closed", () => {
		assert(machine.isBusy());

		assert(isPending(first) && isPending(second) && isPending(third));

		assertEquals(unionKinds(machine.state()), "Closed");
	});

	// When: the open handler finishes
	finish();
	const outcomes = [await wait(first), await wait(second), await wait(third)];

	// Then: each event was handled by the state the one before it left
	await t.step("they ran in order, each from the state before", () => {
		assert(outcomes.every((outcome) => isOk(outcome)));

		assertEquals(
			outcomes.map((outcome) => unionKinds(unwrap(outcome).to)),
			["Open", "Closed", "Open"],
		);

		assert(!machine.isBusy());
	});
});

Deno.test("a sync double fault escapes the send, and the machine keeps draining", async (t) => {
	// Given: a door whose lock handler throws, whose close handler also locks
	// it from inside, and a panic hook that throws too; each lock throws a
	// fresh error, since a runtime reports a payload only once
	const panics = definePanicRuntime();
	const failures: Error[] = [];
	panics.setHook(() => {
		throw new Error("reporter offline");
	});
	const queued: Vow<Sent>[] = [];
	const { machine, writer }: MachineWithWriter<Door> = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Open: {
				close: () => {
					queued.push(writer.send(lock(1)));
					return Ok(Closed());
				},
			},
			Closed: {
				...DOOR.Closed,
				lock: () => {
					const failure = new Error("jammed");
					failures.push(failure);
					throw failure;
				},
			},
		},
		panics,
	});

	// When: the closed door is locked directly
	const thrown = assertThrows(() => writer.send(lock(1)));

	// Then: the hook's failure escapes the send, and nothing is left busy
	await t.step("the double fault escapes the send", () => {
		assert(isPanicHookFailure(thrown));

		assertStrictEquals(thrown.cause.payload, failures[0]);

		assert(!machine.isBusy());
	});

	// When: it is opened, then closed, and the lock queued from inside
	// double faults
	const opened = settledNow(writer.send(open()));
	const closeThrown = assertThrows(() => writer.send(close()));

	// Then: the queued lock settled Panicked with the handler's payload, and
	// a later send still settles
	await t.step("a queued send settles Panicked, and later sends settle", () => {
		assert(isOk(opened));

		assert(isPanicHookFailure(closeThrown));

		assertEquals(queued.length, 1);
		const [lockSent] = queued;

		assert(lockSent !== undefined);
		const locked = settledNow(lockSent);

		assert(isPanicked(locked));

		assertStrictEquals(unwrapPanicked(locked), failures[1]);

		assert(!machine.isBusy());

		assertEquals(unionKinds(machine.state()), "Closed");

		assert(isOk(settledNow(writer.send(open()))));

		assertEquals(unionKinds(machine.state()), "Open");
	});
});

Deno.test("a double fault a send's dependent met escapes once, not reported again", async (t) => {
	// Given: a door whose close handler queues an open, whose dependent panics
	// under a boundary with a throwing hook: a double fault of its own
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => {
		reported.push(payload);
		throw new Error("reporter offline");
	});
	const failure = new Error("dependent jammed");
	const queued: Vow<Sent>[] = [];
	const { machine, writer }: MachineWithWriter<Door> = machineWithWriter<Door>({
		initial: Open(),
		table: {
			...DOOR,
			Open: {
				close: () => {
					const reopening = writer.send(open());
					map(reopening, () => {
						panics.catchUnwind(() => {
							throw failure;
						});
					});
					queued.push(reopening);
					return Ok(Closed());
				},
			},
		},
		panics,
	});

	// When: the door is closed, and the queued open's dependent double faults
	const thrown = assertThrows(() => writer.send(close()));

	// Then: the dependent's own double fault escapes, reported only once
	await t.step("the double fault escapes, not reported again", () => {
		assert(isPanicHookFailure(thrown));

		assertStrictEquals(thrown.cause.payload, failure);

		assertEquals(reported, [failure]);
	});

	// Then: the queued open settled, and the machine isn't left busy
	await t.step("the queued send settled, and nothing is busy", () => {
		const [reopened] = queued;

		assert(reopened !== undefined);

		assert(isOk(settledNow(reopened)));

		assert(!machine.isBusy());

		assertEquals(unionKinds(machine.state()), "Open");
	});
});

Deno.test("a handler that throws is Panicked, and the machine stays put", () => {
	// Given: a door whose lock handler throws, and a quiet panic hook
	const { panics, reported } = quietPanics();
	const failure = new Error("jammed");
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				lock: () => {
					throw failure;
				},
			},
		},
		panics,
	});

	// When: it is locked, then opened
	const locked = settledNow(writer.send(lock(1)));
	const opened = settledNow(writer.send(open()));

	// Then: the lock panicked and was reported once; the open still went through
	assert(isPanicked(locked));

	assertStrictEquals(unwrapPanicked(locked), failure);

	assertEquals(reported, [failure]);

	// When: the caller re-raises the panic through the same runtime
	const reraised = settledNow(panics.catchUnwind(() => unwrap(locked)));

	// Then: it is the same panic, and the hook does not report it again
	assert(isPanicked(reraised));

	assertEquals(reported, [failure]);

	assert(isOk(opened));

	assertEquals(unionKinds(machine.state()), "Open");
});

Deno.test("an async handler that rejects is Panicked", async () => {
	// Given: a door whose open handler rejects
	const { panics, reported } = quietPanics();
	const failure = new Error("hinge gave way");
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: { ...DOOR.Closed, open: () => Promise.reject(failure) },
		},
		panics,
	});

	// When: it is opened
	const sent = await wait(writer.send(open()));

	// Then: the rejection is the panic, reported once, and the door is still closed
	assert(isPanicked(sent));

	assertStrictEquals(unwrapPanicked(sent), failure);

	assertEquals(reported, [failure]);

	assert(isPanicked(settledNow(panics.catchUnwind(() => unwrap(sent)))));

	assertEquals(reported, [failure]);

	assertEquals(unionKinds(machine.state()), "Closed");
});

Deno.test("sendFrom takes the event only from the snapshot it names", async (t) => {
	// Given: a closed door and its snapshot, narrowed
	const { machine, writer } = door();
	const closed = machine.state();

	assert(isolate(closed, "Closed"));

	// When: it is opened from that snapshot
	const fresh = settledNow(writer.sendFrom({ state: closed, event: open() }));

	// Then: the snapshot was current, so the door opened
	await t.step("a current snapshot moves the machine", () => {
		assert(isOk(fresh));

		assertEquals(unionKinds(machine.state()), "Open");
	});

	// When: it is sent from the same, now old, snapshot again
	const stale = settledNow(writer.sendFrom({ state: closed, event: lock(7) }));

	// Then: it is Stale, naming the snapshot sent from and the one held
	await t.step("an old snapshot is Stale", () => {
		assert(isErr(stale));
		const rejection = unwrapErr(stale);

		assert(isolate(rejection, "Stale"));
		const { expected, state } = union(rejection);

		assertStrictEquals(expected, closed);

		assertStrictEquals(state, machine.state());

		assertEquals(unionKinds(machine.state()), "Open");
	});
});

Deno.test("a send from inside a handler runs after it", () => {
	// Given: a door whose close handler also locks it, from inside
	const order: string[] = [];
	const { machine, writer }: MachineWithWriter<Door> = machineWithWriter<Door>({
		initial: Open(),
		table: {
			...DOOR,
			Open: {
				close: () => {
					writer.send(lock(42));
					order.push("close handled");
					return Ok(Closed());
				},
			},
			Closed: {
				...DOOR.Closed,
				lock: ({ event }) => {
					order.push("lock handled");
					return Ok(Locked(union(event)));
				},
			},
		},
		panics: quietPanics().panics,
	});

	// When: it is closed
	writer.send(close());

	// Then: the lock waited for the close, and found the door closed
	assertEquals(order, ["close handled", "lock handled"]);

	assertEquals(unionKinds(machine.state()), "Locked");
});

Deno.test("a dependent that throws is reported and the machine goes on", async () => {
	// Given: a door whose open handler waits, and a quiet panic hook
	const { panics, reported } = quietPanics();
	let finish = (): void => {};
	const gate = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				open: async () => {
					await gate;
					return Ok(Open());
				},
			},
		},
		panics,
	});
	const failure = new Error("listener broke");

	// When: the open's dependent throws as it settles, and a close is queued
	const opened = writer.send(open());
	map(opened, () => {
		throw failure;
	});
	const closed = writer.send(close());
	finish();

	// Then: the throw was reported, and both events still went through
	assert(isOk(await wait(opened)));

	assert(isOk(await wait(closed)));

	assertEquals(unionKinds(machine.state()), "Closed");

	assertEquals(reported.length, 1);
});
