# @sekhmet/machine

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#102](https://github.com/ben-laird/sekhmet/issues/102).

State machines over enums. A `Machine` is the one mutable thing: it holds an
immutable, covariant **snapshot** of its state, and a **table** of handlers,
keyed by state kind and then event kind, replaces that snapshot when an event
moves it. Narrowing a snapshot is always sound, because nothing ever changes
it. The machine can only be read: events go through its **writer**, handed
out once when the machine is made, as `vowWithResolver` hands out a vow's
resolver.

## Example

A machine's states and events are ordinary enums, each with a constructor
function per variant. An event's constructor returns its own variant, so it
fits `sendFrom` from a narrowed snapshot. (A published enum is structured
like `Option`, with predicates and a main class too; this one is cut down.)

The machine hands out its snapshots, and gives its handlers their arrivals,
typed as plain mini enums (`State<M>` is `Enum<M["state"]>` from
`@sekhmet/enum/core/mini`), so the example reads them with the mini core's
functions, imported as a namespace.

```ts
import { Enum, type Isolate, type Kinds, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import { Err, Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { unreachable } from "@sekhmet/workflow/unreachable";
import { machineWithWriter, type Spec } from "@sekhmet/machine";
import { assert, assertEquals } from "@std/assert";

type DoorStateVariants = Split<{
	Open: [];
	Closed: [];
	Locked: [code: number];
}>;
class DoorState extends Enum<DoorStateVariants> {}
const Open = (): DoorState => new DoorState("Open");
const Closed = (): DoorState => new DoorState("Closed");
const Locked = (code: number): DoorState => new DoorState("Locked", code);

type DoorEventVariants = Split<{
	open: [];
	close: [];
	lock: [code: number];
	unlock: [code: number];
}>;
class DoorEvent extends Enum<DoorEventVariants> {}
type DoorEventOf<K extends Kinds<DoorEventVariants>> = enumMini.Enum<
	Isolate<DoorEventVariants, K>
> &
	DoorEvent;
// {}
function narrowed<K extends Kinds<DoorEventVariants>>({
	kind,
	event,
}: {
	readonly kind: K;
	readonly event: DoorEvent;
}): DoorEventOf<K> {
	if (!enumMini.isolate(event, kind)) unreachable();
	return event;
}
const open = (): DoorEventOf<"open"> => {
	return narrowed({ kind: "open", event: new DoorEvent("open") });
};
const close = (): DoorEventOf<"close"> => {
	return narrowed({ kind: "close", event: new DoorEvent("close") });
};
const lock = (code: number): DoorEventOf<"lock"> => {
	return narrowed({ kind: "lock", event: new DoorEvent("lock", code) });
};
const unlock = (code: number): DoorEventOf<"unlock"> => {
	return narrowed({ kind: "unlock", event: new DoorEvent("unlock", code) });
};

type Door = Spec<
	DoorStateVariants,
	DoorEventVariants,
	{ Open: "close"; Closed: "open" | "lock"; Locked: "unlock" },
	"wrong code"
>;

const { machine: door, writer } = machineWithWriter<Door>({
	initial: Closed(),
	table: {
		Open: { close: () => Ok(Closed()) },
		Closed: {
			open: () => Ok(Open()),
			lock: ({ event }) => Ok(Locked(enumMini.union(event))),
		},
		Locked: {
			unlock: ({ state, event }) => {
				if (enumMini.union(state) !== enumMini.union(event)) {
					return Err("wrong code");
				}
				return Ok(Closed());
			},
		},
	},
	panics: definePanicRuntime(),
});

writer.send(lock(1234));
const locked = door.state();

assert(enumMini.isolate(locked, "Locked"), "the door should be locked");

// A send is a main Vow of a main Outcome; a handler's Err leaves the
// machine where it was, and the rejection is main too
const sent = await writer.send(unlock(1)).wait();

assert(
	sent.unwrapErr().isRefusedAnd(({ refusal }) => refusal === "wrong code"),
	"a wrong code should be refused",
);

// Sending from a narrowed snapshot: only Locked's events type-check
await writer.sendFrom({ state: locked, event: unlock(1234) }).wait();

assertEquals(
	enumMini.unionKinds(door.state()),
	"Closed",
	"the right code should unlock the door",
);

assertEquals(
	enumMini.union(locked),
	1234,
	"the old snapshot should never change",
);

writer.send(open());
writer.send(close());

assertEquals(
	door.generation(),
	4,
	"each of the four transitions should move the generation",
);
```

## Ubiquitous language

| Term           | Meaning                                                                                                                              | In code                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| **Spec**       | Everything a machine's types are made of: its states, events, what each state accepts, and why it may refuse                         | `Spec<S, E, A, R>`                                                                                             |
| **Snapshot**   | An immutable enum of the machine's state; a transition replaces it, never changes it                                                 | `State<M>`, `StateOf<M, K>`                                                                                    |
| **Event**      | An immutable enum the machine is sent                                                                                                | `Event<M>`, `EventOf<M, J>`                                                                                    |
| **Accepts**    | Which event kinds a state kind has handlers for                                                                                      | `Accepts`, `Accepted<M, K>`                                                                                    |
| **Table**      | A row of handlers per state kind, keyed by event kind                                                                                | `Table<M>`, `Row<M, K>`                                                                                        |
| **Handler**    | How a state handles an event: `Ok(next)` or `Err(refusal)`, sync or async                                                            | `Handler<M, K, J>`                                                                                             |
| **Arrival**    | An event arriving at a state: what a handler is given, both narrowed, and the generation it is handled at                            | `Arrival<M, K, J>`                                                                                             |
| **Transition** | What the machine did when it took an event: `from`, `event`, `to`, and the generations it left and entered                           | `Transition<M>`                                                                                                |
| **Generation** | How many transitions the machine has made: 0 at first, one more per transition (self-transitions included)                           | `generation()`, `Arrival.generation`, `fromGeneration`, `toGeneration`                                         |
| **Rejection**  | Why it did not: `Unhandled`, `Refused` or `Stale`, naming the state and the event; an enum structured like `Option`                  | `Rejection<M>` (`@sekhmet/machine/rejection`), `rejectedState`, `rejectedEvent`, `refusal`, `unwrapRefused`, … |
| **Terminal**   | A state that accepts nothing, so every later event is `Unhandled`                                                                    | `Terminal<M>`, `isTerminal`                                                                                    |
| **Refusal**    | Why a handler refused an event its state accepts                                                                                     | `Refusal<M>`                                                                                                   |
| **Machine**    | The readable side, covariant: the current snapshot, its generation, and whether it is busy or terminal                               | `Machine<M>`                                                                                                   |
| **Writer**     | The capability to send a machine events, handed out once when it is made; invariant                                                  | `Writer<M>`                                                                                                    |
| **Sending**    | A send, settled or in flight: a main `Vow` of a main `Outcome`: the transition, the rejection or the handler's panic (reported once) | `Sending<M>`                                                                                                   |

## Design record

The open questions and the first choice made on each are in the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/machine.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/machine/LICENSE.md).
