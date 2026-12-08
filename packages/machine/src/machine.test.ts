import { Enum, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { Issue } from "@sekhmet/issue/issue";
import { definePanicRuntime, isPanicHookFailure, Panic } from "@sekhmet/panic";
import { Outcome } from "@sekhmet/panic/outcome";
import { Vow, vowWithResolver } from "@sekhmet/vow";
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
		lock: ({ event }) => Ok(Locked(enumMini.union(event))),
		smash: () => Ok(new Enum("Broken")),
	},
	Locked: {
		unlock: ({ state, event }) => {
			if (enumMini.union(state) !== enumMini.union(event)) {
				return Err("wrong code");
			}
			return Ok(Closed());
		},
	},
	Broken: {},
};

type Sent = Outcome<Result<Transition<Door>, Rejection<Door>>>;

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
	const now = sending.value();

	assert(now.isSome(), "the send should have settled synchronously");
	return now.unwrap();
}

function rejectionKind(sent: Sent): string {
	assert(sent.unwrap().isErr(), "the send should have been rejected");
	return enumMini.unionKinds(sent.unwrap().unwrapErr());
}

Deno.test("an accepted event replaces the snapshot", async (t) => {
	// Given: a closed door and its snapshot
	const { machine, writer } = door();
	const before = machine.state();

	// When: it is opened
	const sent = settledNow(writer.send(open()));

	// Then: the send settled with the transition, at once
	await t.step("the transition names where it went from and to", () => {
		assert(sent.unwrap().isOk(), "an accepted event should settle Ok");
		const { from, event, to } = sent.unwrap().unwrap();

		assertStrictEquals(
			from,
			before,
			"the transition should start from the snapshot the door held",
		);

		assertEquals(
			enumMini.unionKinds(event),
			"open",
			"the transition should name the event that moved it",
		);

		assertStrictEquals(
			to,
			machine.state(),
			"the transition should end at the snapshot the door holds now",
		);
	});

	await t.step("the old snapshot is unchanged", () => {
		assertEquals(
			enumMini.unionKinds(before),
			"Closed",
			"the snapshot taken before the send should still be Closed",
		);

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Open",
			"the door should hold a new, Open snapshot",
		);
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
		assert(moved instanceof Outcome, "a transition should be a main Outcome");

		assertEquals(
			enumMini.unionKinds(moved.unwrap().unwrap().to),
			"Open",
			"the transition should end at the Open snapshot",
		);
	});
	await t.step("a rejection is a main Err of a main Rejection", () => {
		assert(
			rejected instanceof Outcome,
			"a rejection should settle a main Outcome",
		);
		const rejection = rejected.unwrap().unwrapErr();

		assert(
			rejection instanceof Rejection,
			"the Err should hold a main Rejection",
		);

		assert(rejection.isUnhandled(), "opening an open door should be Unhandled");

		assertEquals(
			enumMini.unionKinds(rejection.rejectedEvent()),
			"open",
			"the rejection should name the event it rejected",
		);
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
		assert(now instanceof Vow, "a settled send should be a main Vow");

		assert(
			now.value().unwrap().isOk(),
			"a settled send's value should be a main Some of its Ok outcome",
		);
	});
	await t.step("a send in flight is a main Vow until it settles", async () => {
		assert(later instanceof Vow, "a send in flight should be a main Vow");

		assert(later.value().isNone(), "a send in flight should have no value yet");
		finish();

		assert(
			(await later.wait()).unwrap().isOk(),
			"the send should settle Ok once its handler finishes",
		);
	});
});

Deno.test("a narrowed snapshot stays narrowed after a send", () => {
	// Given: a locked door's snapshot, narrowed
	/** The code the door is locked with, and unlocked with. */
	const CODE = 1234;

	const { machine, writer } = door(Locked(CODE));
	const snapshot = machine.state();

	assert(enumMini.isolate(snapshot, "Locked"), "the door should start Locked");

	// When: the door is unlocked
	writer.send(unlock(CODE));

	// Then: the narrowed snapshot still holds what it was narrowed to
	const code: number = enumMini.union(snapshot);

	assertEquals(
		code,
		CODE,
		"the old, narrowed snapshot should still hold its code",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Closed",
		"the right code should unlock the door",
	);
});

Deno.test("an event the state has no handler for is Unhandled", () => {
	// Given: an open door
	const { machine, writer } = door(Open());

	// When: it is opened again
	const sent = settledNow(writer.send(open()));

	// Then: the rejection names the state and the event; nothing moved
	assert(sent.unwrap().isErr(), "an event with no handler should be rejected");
	const rejection = sent.unwrap().unwrapErr();

	assert(
		enumMini.isolate(rejection, "Unhandled"),
		"an event with no handler should be Unhandled",
	);
	const { state, event } = enumMini.union(rejection);

	assertEquals(
		[enumMini.unionKinds(state), enumMini.unionKinds(event)],
		["Open", "open"],
		"the rejection should name the Open state and the open event",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Open",
		"an Unhandled event should leave the door where it was",
	);
});

Deno.test("a handler's Err is Refused, with its refusal", () => {
	// Given: a door locked with one code
	/** The code the door is locked with. */
	const CODE = 1234;

	/** A code that is not {@linkcode CODE}. */
	const WRONG_CODE = 1;

	/** Why the door refuses a wrong code. */
	const REFUSAL = "wrong code";

	const { machine, writer } = door(Locked(CODE));

	// When: it is unlocked with the wrong code
	const sent = settledNow(writer.send(unlock(WRONG_CODE)));

	// Then: it is refused, and still locked
	assert(sent.unwrap().isErr(), "a wrong code should be rejected");
	const rejection = sent.unwrap().unwrapErr();

	assert(
		enumMini.isolate(rejection, "Refused"),
		"a handler's Err should be Refused",
	);

	assertEquals(
		enumMini.union(rejection).refusal,
		REFUSAL,
		"the rejection should carry the handler's refusal",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Locked",
		"a refused unlock should leave the door locked",
	);
});

Deno.test("a terminal state rejects every event", () => {
	// Given: a closed door
	const { machine, writer } = door();

	assert(!machine.isTerminal(), "a closed door should not be terminal");

	// When: it is smashed
	writer.send(smash());

	// Then: it is terminal, and every later event is Unhandled
	assert(machine.isTerminal(), "a broken door should be terminal");
	for (const event of [open(), close(), lock(1), unlock(1), smash()]) {
		assertEquals(
			rejectionKind(settledNow(writer.send(event))),
			"Unhandled",
			"a terminal state should leave every event Unhandled",
		);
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
	const sent = writer.send(new Enum("ping")).value();

	// Then: it is a transition from the snapshot to itself
	assert(sent.isSome(), "a sync handler's send should settle at once");
	const outcome = sent.unwrap();

	assert(outcome.unwrap().isOk(), "a handler's own state should be accepted");

	assertStrictEquals(
		outcome.unwrap().unwrap().from,
		before,
		"the self-transition should start from the snapshot",
	);

	assertStrictEquals(
		outcome.unwrap().unwrap().to,
		before,
		"the self-transition should end at the same snapshot",
	);
});

Deno.test("every transition moves the generation by one; a rejection or panic doesn't", async (t) => {
	// Given: a closed door whose smash handler throws, at generation 0
	/** The code the door is locked with, and unlocked with. */
	const CODE = 7;

	/** A code that is not {@linkcode CODE}. */
	const WRONG_CODE = 1;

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
		assertEquals(
			machine.generation(),
			0,
			"a new machine should be at generation 0",
		);
	});

	// When: it is locked, then sent a wrong code, an unhandled event and a smash
	const locked = settledNow(writer.send(lock(CODE)));
	const refused = settledNow(writer.send(unlock(WRONG_CODE)));
	const unhandled = settledNow(writer.send(open()));

	// Then: the transition names both generations, and the rejections moved nothing
	await t.step("a transition names the generations it left and entered", () => {
		assert(locked.unwrap().isOk(), "locking a closed door should be accepted");
		const { fromGeneration, toGeneration } = locked.unwrap().unwrap();

		assertEquals(
			[fromGeneration, toGeneration],
			[0, 1],
			"the first transition should move from generation 0 to 1",
		);
	});
	await t.step("a rejection leaves the generation as it was", () => {
		assertEquals(
			rejectionKind(refused),
			"Refused",
			"a wrong code should be Refused",
		);

		assertEquals(
			rejectionKind(unhandled),
			"Unhandled",
			"opening a locked door should be Unhandled",
		);

		assertEquals(
			machine.generation(),
			1,
			"rejections should leave the generation where the transition put it",
		);
	});

	// When: it is unlocked, then the smash handler panics
	settledNow(writer.send(unlock(CODE)));
	const smashed = settledNow(writer.send(smash()));

	// Then: the unlock moved it to 2, and the panic left it there
	await t.step("a panic leaves the generation as it was", () => {
		assert(smashed.isPanicked(), "a throwing handler should settle Panicked");

		assertEquals(
			machine.generation(),
			2,
			"the panic should leave the generation where the unlock put it",
		);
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
	const sent = writer.send(new Enum("ping")).value();

	// Then: each ping was a generation, though the snapshot never changed
	assert(sent.isSome(), "a sync handler's send should settle at once");
	const second = sent.unwrap();

	assert(second.unwrap().isOk(), "a self-transition should be accepted");

	assertEquals(
		second.unwrap().unwrap().fromGeneration,
		1,
		"the second ping should leave generation 1",
	);

	assertEquals(
		second.unwrap().unwrap().toGeneration,
		2,
		"the second ping should enter generation 2",
	);

	assertEquals(
		machine.generation(),
		2,
		"two self-transitions should move the generation twice",
	);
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
	const sent = [1, 2, 3].map(() => writer.send(new Enum("ping")).value());

	// Then: each handler saw the generation its transition left
	assertEquals(
		seen,
		[0, 1, 2],
		"each handler should see the generation it handles at",
	);
	const left = sent.map((settled) => {
		assert(settled.isSome(), "a sync handler's send should settle at once");
		const outcome = settled.unwrap();

		assert(outcome.unwrap().isOk(), "each ping should be accepted");
		return outcome.unwrap().unwrap().fromGeneration;
	});

	assertEquals(
		left,
		seen,
		"each transition should leave the generation its handler saw",
	);

	assertEquals(
		machine.generation(),
		3,
		"three pings should move the generation three times",
	);
});

Deno.test("an async transition moves the generation when it settles", async () => {
	// Given: a machine whose handler settles later
	type Slow = Spec<Split<{ A: []; B: [] }>, Split<{ go: [] }>>;
	const { vow, resolve } = vowWithResolver<void>();
	const { machine, writer } = machineWithWriter<Slow>({
		initial: new Enum("A"),
		table: {
			A: { go: () => vow.map(() => Ok(new Enum("B"))).wait() },
			B: { go: () => Ok(new Enum("A")) },
		},
		panics: quietPanics().panics,
	});

	// When: it is sent an event, and the handler is still in flight
	const sending = writer.send(new Enum("go"));

	// Then: the generation moves only once the handler settles
	assertEquals(
		machine.generation(),
		0,
		"a transition in flight should not move the generation yet",
	);
	resolve();
	await sending.wait();

	assertEquals(
		machine.generation(),
		1,
		"the settled transition should move the generation",
	);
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
		assert(machine.isBusy(), "a machine with a handler in flight is busy");

		assert(
			first.isPending() && second.isPending() && third.isPending(),
			"every send should wait while the first handler is in flight",
		);

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Closed",
			"the door should not move while the handler is in flight",
		);
	});

	// When: the open handler finishes
	finish();
	const outcomes = [
		await first.wait(),
		await second.wait(),
		await third.wait(),
	];

	// Then: each event was handled by the state the one before it left
	await t.step("they ran in order, each from the state before", () => {
		assert(
			outcomes.every((outcome) => {
				return outcome.isOkAnd((result) => result.isOk());
			}),
			"each queued event should be accepted by the state before it",
		);

		assertEquals(
			outcomes.map((outcome) => {
				return enumMini.unionKinds(outcome.unwrap().unwrap().to);
			}),
			["Open", "Closed", "Open"],
			"the queued events should run in the order they were sent",
		);

		assert(!machine.isBusy(), "a drained machine should not be busy");
	});
});

Deno.test("a sync double fault escapes the send, and the machine keeps draining", async (t) => {
	// Given: a door whose lock handler throws, whose close handler also locks
	// it from inside, and a panic hook that throws too; each lock throws a
	// fresh panic, since a runtime reports a payload only once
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
					const failure = new Panic({ message: "jammed", cause: null });
					failures.push(failure);
					throw failure;
				},
			},
		},
		panics,
	});

	// When: the closed door is locked directly
	const thrown = assertThrows(
		() => writer.send(lock(1)),
		"a double fault should escape the send",
	);

	// Then: the hook's failure escapes the send, and nothing is left busy
	await t.step("the double fault escapes the send", () => {
		assert(
			isPanicHookFailure(thrown),
			"what escapes should be the panic hook's failure",
		);

		assertStrictEquals(
			Issue.fromMini(thrown.cause).value().payload,
			failures[0],
			"the hook failure should carry the handler's panic",
		);

		assert(!machine.isBusy(), "a double fault should not leave it busy");
	});

	// When: it is opened, then closed, and the lock queued from inside
	// double faults
	const opened = settledNow(writer.send(open()));
	const closeThrown = assertThrows(
		() => writer.send(close()),
		"the queued lock's double fault should escape the close",
	);

	// Then: the queued lock settled Panicked with the handler's payload, and
	// a later send still settles
	await t.step("a queued send settles Panicked, and later sends settle", () => {
		assert(
			opened.unwrap().isOk(),
			"opening the closed door should be accepted",
		);

		assert(
			isPanicHookFailure(closeThrown),
			"what escapes the close should be the panic hook's failure",
		);

		assertEquals(queued.length, 1, "the close should have queued one lock");
		const [lockSent] = queued;

		assert(lockSent !== undefined, "the queued lock should be recorded");
		const locked = settledNow(lockSent);

		assert(locked.isPanicked(), "the queued lock should settle Panicked");

		assertStrictEquals(
			locked.unwrapPanicked(),
			failures[1],
			"the queued lock's panic should be its handler's payload",
		);

		assert(!machine.isBusy(), "the machine should have drained its queue");

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Closed",
			"the close should have gone through before the lock panicked",
		);

		assert(
			settledNow(writer.send(open())).unwrap().isOk(),
			"a later send should still settle",
		);

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Open",
			"the later open should move the door",
		);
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
	const failure = new Panic({ message: "dependent jammed", cause: null });
	const queued: Vow<Sent>[] = [];
	const { machine, writer }: MachineWithWriter<Door> = machineWithWriter<Door>({
		initial: Open(),
		table: {
			...DOOR,
			Open: {
				close: () => {
					const reopening = writer.send(open());
					reopening.map(() => {
						return panics.catchUnwind(() => {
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
	const thrown = assertThrows(
		() => writer.send(close()),
		"the dependent's double fault should escape the send",
	);

	// Then: the dependent's own double fault escapes, reported only once
	await t.step("the double fault escapes, not reported again", () => {
		assert(
			isPanicHookFailure(thrown),
			"what escapes should be the panic hook's failure",
		);

		assertStrictEquals(
			Issue.fromMini(thrown.cause).value().payload,
			failure,
			"the hook failure should carry the dependent's panic",
		);

		assertEquals(
			reported,
			[failure],
			"the dependent's panic should be reported once",
		);
	});

	// Then: the queued open settled, and the machine isn't left busy
	await t.step("the queued send settled, and nothing is busy", () => {
		const [reopened] = queued;

		assert(reopened !== undefined, "the queued open should be recorded");

		assert(
			settledNow(reopened).unwrap().isOk(),
			"the queued open should settle Ok",
		);

		assert(!machine.isBusy(), "the machine should have drained its queue");

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Open",
			"the queued open should have reopened the door",
		);
	});
});

Deno.test("a handler that throws is Panicked, and the machine stays put", () => {
	// Given: a door whose lock handler throws, and a quiet panic hook
	const { panics, reported } = quietPanics();
	const failure = new Panic({ message: "jammed", cause: null });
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
	assert(locked.isPanicked(), "a throwing handler should settle Panicked");

	assertStrictEquals(
		locked.unwrapPanicked(),
		failure,
		"the panic should be what the handler threw",
	);

	assertEquals(reported, [failure], "the panic should be reported once");

	// When: the caller re-raises the panic through the same runtime
	const reraised = settledNow(panics.catchUnwind(() => locked.unwrap()));

	// Then: it is the same panic, and the hook does not report it again
	assert(reraised.isPanicked(), "re-raising the panic should settle Panicked");

	assertEquals(
		reported,
		[failure],
		"a re-raised panic should not be reported again",
	);

	assert(opened.unwrap().isOk(), "the open after the panic should be accepted");

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Open",
		"the machine should go on after a panic",
	);
});

Deno.test("a handler's foreign throw settles the send Panicked with its wrapper, reported once", () => {
	/** What the lock handler throws: no Panic, and no identity. */
	const THROWN = "jammed";

	// Given: a door whose lock handler throws a string, and a quiet panic hook
	const { panics, reported } = quietPanics();
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: {
				...DOOR.Closed,
				lock: () => {
					throw THROWN;
				},
			},
		},
		panics,
	});

	// When: it is locked, and the caller re-raises the panic under the runtime
	const locked = settledNow(writer.send(lock(1)));
	const reraised = settledNow(panics.catchUnwind(() => locked.unwrap()));

	// Then: the send settled with a Panic of the string, the door unmoved
	const payload = locked.unwrapPanicked();

	assert(payload instanceof Panic, "a foreign throw should settle as a Panic");

	assertStrictEquals(
		payload.cause,
		THROWN,
		"the panic's cause should be what the handler threw",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Closed",
		"a panicking handler should leave the door as it was",
	);

	// Then: it was reported once, and re-raised as itself
	assertEquals(reported, [payload], "a foreign throw should be reported once");

	assertStrictEquals(
		reraised.unwrapPanicked(),
		payload,
		"re-raising should carry the same wrapper",
	);
});

Deno.test("an async handler that rejects is Panicked", async () => {
	// Given: a door whose open handler rejects
	const { panics, reported } = quietPanics();
	const failure = new Panic({ message: "hinge gave way", cause: null });
	const { machine, writer } = machineWithWriter<Door>({
		initial: Closed(),
		table: {
			...DOOR,
			Closed: { ...DOOR.Closed, open: () => Promise.reject(failure) },
		},
		panics,
	});

	// When: it is opened
	const sent = await writer.send(open()).wait();

	// Then: the rejection is the panic, reported once, and the door is still closed
	assert(sent.isPanicked(), "a rejecting handler should settle Panicked");

	assertStrictEquals(
		sent.unwrapPanicked(),
		failure,
		"the panic should be the handler's rejection",
	);

	assertEquals(reported, [failure], "the panic should be reported once");

	assert(
		settledNow(panics.catchUnwind(() => sent.unwrap())).isPanicked(),
		"re-raising the panic should settle Panicked",
	);

	assertEquals(
		reported,
		[failure],
		"a re-raised panic should not be reported again",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Closed",
		"a panicked open should leave the door closed",
	);
});

Deno.test("sendFrom takes the event only from the snapshot it names", async (t) => {
	// Given: a closed door and its snapshot, narrowed
	const { machine, writer } = door();
	const closed = machine.state();

	assert(enumMini.isolate(closed, "Closed"), "the door should start Closed");

	// When: it is opened from that snapshot
	const fresh = settledNow(writer.sendFrom({ state: closed, event: open() }));

	// Then: the snapshot was current, so the door opened
	await t.step("a current snapshot moves the machine", () => {
		assert(
			fresh.unwrap().isOk(),
			"a send from the current snapshot should be accepted",
		);

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Open",
			"the send from the current snapshot should open the door",
		);
	});

	// When: it is sent from the same, now old, snapshot again
	const stale = settledNow(writer.sendFrom({ state: closed, event: lock(7) }));

	// Then: it is Stale, naming the snapshot sent from and the one held
	await t.step("an old snapshot is Stale", () => {
		assert(
			stale.unwrap().isErr(),
			"a send from an old snapshot should be rejected",
		);
		const rejection = stale.unwrap().unwrapErr();

		assert(
			enumMini.isolate(rejection, "Stale"),
			"a send from an old snapshot should be Stale",
		);
		const { expected, state } = enumMini.union(rejection);

		assertStrictEquals(
			expected,
			closed,
			"the rejection should name the snapshot it was sent from",
		);

		assertStrictEquals(
			state,
			machine.state(),
			"the rejection should name the snapshot the machine holds",
		);

		assertEquals(
			enumMini.unionKinds(machine.state()),
			"Open",
			"a Stale send should leave the door where it was",
		);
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
					return Ok(Locked(enumMini.union(event)));
				},
			},
		},
		panics: quietPanics().panics,
	});

	// When: it is closed
	writer.send(close());

	// Then: the lock waited for the close, and found the door closed
	assertEquals(
		order,
		["close handled", "lock handled"],
		"a send from inside a handler should run after that handler",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Locked",
		"the inner lock should find the door closed, and lock it",
	);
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
	opened.map(() => {
		throw failure;
	});
	const closed = writer.send(close());
	finish();

	// Then: the throw was reported, and both events still went through
	assert(
		(await opened.wait()).unwrap().isOk(),
		"the open should settle Ok though its dependent threw",
	);

	assert(
		(await closed.wait()).unwrap().isOk(),
		"the queued close should still be handled",
	);

	assertEquals(
		enumMini.unionKinds(machine.state()),
		"Closed",
		"the machine should go on to close the door",
	);

	assertEquals(
		reported.length,
		1,
		"the dependent's throw should be reported once",
	);
});
