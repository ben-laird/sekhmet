---
kind: reference
---

# Glossary

The terms of `@sekhmet/machine`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Enum`](../../../docs/glossary.md#enum) and [variants](../../../docs/glossary.md#variant),
[`Option`](../../../docs/glossary.md#option), [`Result`](../../../docs/glossary.md#result),
[`Outcome`](../../../docs/glossary.md#outcome), [`Vow`](../../../docs/glossary.md#vow),
[`Panic`](../../../docs/glossary.md#panic), [panic boundaries](../../../docs/glossary.md#panic-boundary), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here. The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/machine.md)
says why each term is shaped the way it is.

## Types

- **Spec** (`Spec<S, E, A, R>`): everything a machine's types are made of:
  its state variants, its event variants, what each state accepts, and why
  a handler may refuse. Every related type takes the one spec.
- **Snapshot** (`State<M>`, `StateOf<M, K>`): an immutable enum of the
  machine's state. A transition replaces it and never changes it, so
  narrowing a snapshot is always sound.
- **Event** (`Event<M>`, `EventOf<M, J>`): an immutable enum the machine is
  sent.
- **Accepts** (`Accepts`, `Accepted<M, K>`, `AcceptedByAll<M, K>`): which
  event kinds a state kind has handlers for. A snapshot of several kinds
  accepts only the events they all accept.
- **Terminal** (`Terminal<M>`, `isTerminal()`): a state that accepts
  nothing, so every later event is `Unhandled`.
- **Refusal** (`Refusal<M>`): why a handler refused an event its state
  accepts.

## Handling events

- **Table** (`Table<M>`, `Row<M, K>`): a row of handlers per state kind,
  keyed by event kind. Every state has a row, and a row has exactly the
  handlers its state accepts.
- **Handler** (`Handler<M, K, J>`): how a state handles an event: `Ok(next)`
  with the next snapshot, or `Err(refusal)`, sync or async. A handler that
  throws or rejects panics.
- **Arrival** (`Arrival<M, K, J>`): an event arriving at a state, which is
  what a handler is given: the snapshot and the event, each narrowed to the
  handler's kinds, and the generation it is handled at.
- **Transition** (`Transition<M>`): what the machine did when it took an
  event: `from`, `event`, `to`, and the generations it left and entered. A
  handler that returns its own state makes a self-transition.
- **Generation** (`generation()`, `Arrival.generation`, `fromGeneration`,
  `toGeneration`): how many transitions the machine has made: 0 at first,
  and one more per transition, self-transitions included. A rejection or a
  panic leaves it as it was.
- **Rejection** (`Rejection<M>`, `@sekhmet/machine/rejection`): why the
  machine did not take an event, naming the state that rejected it and the
  event (`rejectedState`, `rejectedEvent`). An enum structured like
  `Option`, with three variants:
  - **Unhandled**: the state has no handler for the event.
  - **Refused**: the handler returned `Err`, carrying its refusal
    (`refusal`).
  - **Stale**: the event was sent with `sendFrom` from a snapshot the
    machine no longer holds, naming the snapshot it was sent from
    (`expected`).

  Its `expect…` and `unwrap…` panic on another variant with
  `@sekhmet/enum`'s `enum/UnexpectedVariant` issue as the cause.

## The machine and its writer

- **Machine** (`Machine<M>`): the readable side, covariant: the current
  snapshot, its generation, and whether it is busy or terminal. No view of a
  machine can write to it.
- **Writer** (`Writer<M>`): the capability to send a machine events, handed
  out once when the machine is made (`machineWithWriter`, or the
  constructor's `withWriter`). It is invariant, so it can't be widened to
  send a wider event.
- **Send** (`send`, `sendFrom`): handing the machine an event. `sendFrom`
  names the snapshot it is sent from, so only that snapshot's accepted
  events type-check, and it is `Stale` if the machine has moved on.
- **Sending** (`Sending<M>`): a send, settled or in flight: a main `Vow` of
  a main `Outcome`, `Ok` with a main `Result` of the transition or the
  rejection, or `Panicked` with the handler's panic (reported once). It
  settles at once when the handler is synchronous.
- **Busy** (`isBusy()`): a machine is busy while it handles an event. Events
  sent meanwhile, even from inside a handler, wait their turn and are
  handled in the order sent, by the state the machine is in when their turn
  comes.
