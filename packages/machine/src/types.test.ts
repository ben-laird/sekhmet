import {
	Enum,
	type SomeVariant,
	type Split,
	type Values,
} from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { vowWithResolver } from "@sekhmet/vow";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type Accepted,
	type AcceptedByAll,
	type Arrival,
	type EventOf,
	type Machine,
	type MachineWithWriter,
	machineWithWriter,
	type Row,
	type Spec,
	type State,
	type StateOf,
	type Table,
	type Terminal,
	type Writer,
} from "@/mod.ts";

type DoorStates = Split<{ Open: []; Closed: []; Locked: [code: number] }>;
type DoorEvents = Split<{
	open: [];
	close: [];
	lock: [code: number];
	unlock: [code: number];
}>;
type DoorAccepts = {
	Open: "close";
	Closed: "open" | "lock";
	Locked: "unlock";
};
type Door = Spec<DoorStates, DoorEvents, DoorAccepts, "wrong code">;
type LooseDoor = Spec<DoorStates, DoorEvents, DoorAccepts, string>;

const Closed = (): State<Door> => new Enum("Closed");
const open = (): EventOf<Door, "open"> => new Enum("open");
const close = (): EventOf<Door, "close"> => new Enum("close");
const unlock = (code: number): EventOf<Door, "unlock"> => {
	return new Enum("unlock", code);
};

const TABLE: Table<Door> = {
	Open: { close: () => Ok(Closed()) },
	Closed: {
		open: () => Ok(new Enum("Open")),
		lock: ({ event }) => Ok(new Enum("Locked", enumMini.union(event))),
	},
	Locked: {
		unlock: ({ state, event }) => {
			if (
				enumMini.isolate(state, "Locked") &&
				enumMini.isolate(event, "unlock")
			)
				return Ok(Closed());
			return Err("wrong code");
		},
	},
};

function door(): MachineWithWriter<Door> {
	return machineWithWriter<Door>({
		initial: Closed(),
		table: TABLE,
		panics: definePanicRuntime(),
	});
}

Deno.test("a spec's derived types are exact", () => {
	// Given: the door's spec

	// When / Then: a narrowed snapshot holds its variant's value
	assertType<
		IsExact<Values<DoorStates & [kind: "Locked", code: number]>, number>
	>(true);
	assertType<IsExact<Accepted<Door, "Closed">, "open" | "lock">>(true);

	// Then: a snapshot of several kinds accepts what they have in common
	assertType<IsExact<AcceptedByAll<Door, "Locked">, "unlock">>(true);
	assertType<IsExact<AcceptedByAll<Door, "Open" | "Closed">, never>>(true);

	// Then: a state that accepts nothing is terminal
	type Ended = Spec<
		Split<{ Running: []; Done: [] }>,
		Split<{ finish: [] }>,
		{ Running: "finish"; Done: never }
	>;
	assertType<IsExact<Terminal<Ended>, "Done">>(true);
	assertType<IsExact<Terminal<Door>, never>>(true);
});

Deno.test("a handler is given its state and event, narrowed", () => {
	// Given: the arrival a Locked handler for unlock receives
	type Unlocking = Arrival<Door, "Locked", "unlock">;

	// When / Then: both are narrowed to the handler's kinds
	assertType<IsExact<Unlocking["state"], StateOf<Door, "Locked">>>(true);
	assertType<IsExact<Unlocking["event"], EventOf<Door, "unlock">>>(true);

	// Then: their values are the variants' values
	type Code = ReturnType<
		typeof enumMini.union<DoorStates & SomeVariant<"Locked">>
	>;
	assertType<IsExact<Code, number>>(true);
	type Given = ReturnType<
		typeof enumMini.union<DoorEvents & SomeVariant<"unlock">>
	>;
	assertType<IsExact<Given, number>>(true);
});

Deno.test("a table must have exactly the handlers its spec accepts", () => {
	// Given: the door's handlers
	const { Open, Closed: closedRow } = TABLE;
	const reopen = () => Ok(Closed());
	const jam = () => Err("jammed");

	// When / Then: a row missing an accepted handler is rejected
	// @ts-expect-error Closed accepts lock, which has no handler
	const missing: Row<Door, "Closed"> = { open: closedRow.open };

	// Then: a handler for an event the state does not accept is rejected
	// @ts-expect-error Open does not accept open
	const extra: Row<Door, "Open"> = { ...Open, open: reopen };

	// Then: a table missing a state's row is rejected
	// @ts-expect-error every state needs a row, even a terminal one
	const partial: Table<Door> = { Open, Closed: closedRow };

	// Then: a refusal of the wrong type is rejected
	// @ts-expect-error the door refuses only with "wrong code"
	const refusing: Row<Door, "Open"> = { close: jam };

	void [missing, extra, partial, refusing];
});

Deno.test("sendFrom accepts only the narrowed snapshot's events", () => {
	// Given: a closed door and its snapshot
	const { machine, writer } = door();
	const snapshot = machine.state();

	// When / Then: an unnarrowed snapshot accepts only what every state does
	// @ts-expect-error Open, Closed and Locked have no event in common
	writer.sendFrom({ state: snapshot, event: open() });

	// Then: narrowed to Closed, open is accepted and close is not
	if (enumMini.isolate(snapshot, "Closed")) {
		writer.sendFrom({ state: snapshot, event: open() });
		// @ts-expect-error Closed does not accept close
		writer.sendFrom({ state: snapshot, event: close() });
		// @ts-expect-error Closed does not accept unlock
		writer.sendFrom({ state: snapshot, event: unlock(1) });
	}
});

Deno.test("send accepts only the spec's events", () => {
	// Given: a door's writer
	const { writer } = door();

	// When / Then: an event of another spec is rejected
	// @ts-expect-error ring is not a door event
	writer.send(new Enum<[kind: "ring"]>("ring"));

	// Then: a door event with the wrong payload is rejected
	// @ts-expect-error unlock carries a number
	writer.send(new Enum<[kind: "unlock", code: string]>("unlock", "1234"));
});

Deno.test("a machine and its snapshots are covariant; its writer is invariant", () => {
	// Given: a door that refuses with "wrong code", and one that refuses with any string
	const strict = door();
	const loose = machineWithWriter<LooseDoor>({
		initial: new Enum("Closed"),
		table: {
			Open: { close: () => Ok(new Enum("Closed")) },
			Closed: {
				open: () => Ok(new Enum("Open")),
				lock: () => Ok(new Enum("Locked", 1)),
			},
			Locked: { unlock: () => Err("any reason") },
		},
		panics: definePanicRuntime(),
	});

	// When / Then: a machine widens, since it only reads; narrowing is rejected
	const widened: Machine<LooseDoor> = strict.machine;
	// @ts-expect-error a machine of any refusal is not one of "wrong code"
	const narrowed: Machine<Door> = loose.machine;

	// Then: the same again after the reverse, against cached variance
	const widenedAgain: Machine<LooseDoor> = strict.machine;
	// @ts-expect-error still rejected after the widening was cached
	const narrowedAgain: Machine<Door> = loose.machine;

	// Then: neither writer is the other, in either order
	// @ts-expect-error widening a writer would let it send the wider type
	const wideWriter: Writer<LooseDoor> = strict.writer;
	// @ts-expect-error narrowing a writer is rejected too
	const narrowWriter: Writer<Door> = loose.writer;

	// Then: a function-typed view of the writer with a wider event is rejected
	// @ts-expect-error send is a property, so its parameter is checked contravariantly
	const view: { readonly send: (event: unknown) => unknown } = strict.writer;

	// Then: a narrowed snapshot widens to a snapshot; the reverse is rejected
	const snapshot = strict.machine.state();
	if (enumMini.isolate(snapshot, "Closed")) {
		const wide: State<Door> = snapshot;
		void wide;
	}
	// @ts-expect-error an arbitrary snapshot is not a Closed one
	const closed: StateOf<Door, "Closed"> = snapshot;

	void [
		widened,
		narrowed,
		widenedAgain,
		narrowedAgain,
		wideWriter,
		narrowWriter,
		view,
		closed,
	];
});

Deno.test("no view of a machine can write to it (#98)", () => {
	// Given: a door's machine, without its writer
	const { machine } = door();

	// When / Then: a method-syntax view, the one TypeScript checks bivariantly, is rejected
	// @ts-expect-error a machine has no send: only its writer does
	const methodView: { send(event: unknown): unknown } = machine;

	// Then: the machine's whole surface is its reads
	assertType<
		IsExact<
			keyof Machine<Door>,
			"state" | "generation" | "isBusy" | "isTerminal"
		>
	>(true);
	void methodView;
});

Deno.test("accepted: a method-syntax view accepts a writer, as it does a resolver", () => {
	// Given: a door's writer, and a vow with its resolver
	const { writer } = door();
	const resolving = vowWithResolver<number>();

	// When: each is viewed through a method signature with a wider parameter
	const writerView: { send(event: unknown): unknown } = writer;
	const resolverView: { resolve(value: unknown): void } = resolving;

	// Then: both compile: TypeScript compares bivariantly when the target is a
	// method, a trade-off accepted for the writer as for the resolver (#98)
	assertType<IsExact<Parameters<typeof writerView.send>[0], unknown>>(true);
	assertType<IsExact<Parameters<typeof resolverView.resolve>[0], unknown>>(
		true,
	);
});

Deno.test("known hole: a row built elsewhere may carry an extra handler", () => {
	// Given: an Open row with an extra open handler, built before it is typed
	const built = { close: () => Ok(Closed()), open: () => Ok(Closed()) };

	// When: it is used as a row, where excess properties go unchecked
	const row: Row<Door, "Open"> = built;

	// Then: it compiles, and the machine would find and run the extra
	// handler, since a row's keys are all it has at run time
	assertType<IsExact<keyof typeof row, "close">>(true);
	void row;
});
