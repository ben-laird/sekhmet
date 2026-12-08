---
kind: reference
---

# Glossary

The terms of `@sekhmet/nun`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Panic`](../../../docs/glossary.md#panic),
[panic runtime](../../../docs/glossary.md#panic-runtime) and
[boundary](../../../docs/glossary.md#panic-boundary),
[`Option`](../../../docs/glossary.md#option),
[`Result`](../../../docs/glossary.md#result),
[unwrap](../../../docs/glossary.md#unwrap), [enum](../../../docs/glossary.md#enum)
and [variant](../../../docs/glossary.md#variant), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## The node and its views

- **Realm**: one JavaScript execution context with one event loop and clock:
  a page, a worker, a process. Nun's scope.
- **Island**: an interactive region of a page, treated as its own node in a
  distributed system inside one realm. It lives in user code.
- **Nun**, **node** (`Nun`, internal): the kernel, an observer set with
  synchronous, trampolined delivery. It knows nothing of sending or
  receiving, and is never exported.
- **View**: a narrow capability onto a node. Views attenuate, never amplify:
  a receiver can't lead back to the node's write side.
- **Sender** (`Sender<in T, in E>`): the write-only view. It sends values,
  ends the stream and closes. Contravariant in its values and errors.
- **Receiver** (`Receiver<out T, out E>`): the read-only view, and the
  grouping: anyone may subscribe. It carries every combinator. Covariant in
  its values and errors.
- **Channel** (`channel({ panics })`): making a node and handing out its two
  views, never the node.

## Signals

- **Signal** (`Signal<T, E>`): what a node delivers: values, then at most
  one terminal, matched exhaustively. `E` is what a failure holds; `never`
  can't fail.
- **Terminal** (`Terminal`, `isTerminal`): a signal that ends the stream:
  `Done`, `Failed`, `Closed` or `Panicked`. Nothing is delivered after one.
- **Done**, **Failed** (`Done()`, `Failed(error)`): the stream terminals:
  the producer finished, or failed with an error.
- **Panicked** (`Panicked(payload)`): a bug upstream threw. The payload is
  the `Panic` the boundary caught, reported once.
- **Closed**, **closer** (`Closed({ by })`, `Closer`): the connection
  terminal: a connection was severed, and `by` says by whom. The receiver
  decides whether that is an error or a clean end.

## Subscribing

- **Observer** (`Observer<T, E>`): a synchronous sink that hears each signal
  as it is delivered.
- **Subscription** (`Subscription`): one observer's lightweight handle on a
  receiver: its own lifetime, with a status.
- **Status** (`SubscriptionStatus`): where a subscription is, queryable at
  any time: `Active`, `Ended(terminal)` or `Unsubscribed`. It leads the
  stream, never trails it. A throwing observer is unsubscribed,
  `Ended(Panicked)`.
- **Lifetime** (`.lifetime()`, `.close()`, `using`): each sender, receiver
  and subscription is its own `@sekhmet/lifetime` lifetime, owned by
  nothing. `close()` is idempotent.
- **Edge** (`subscribe`, `values`, `for await`): where the synchronous
  graph meets a consumer: a synchronous listener, or async pull with
  `for await` over `values()`, which yields each value and holds the end in
  `ended`. A panic rejects the loop. The only place with a buffer.

## Combinators and time

- **Combinator** (`map`, `filter`, `distinct`, `merge`, `debounce`, `let`): a function
  from receivers to a receiver, building a new node. Sugar (a method)
  desugars to it (a mini function).
- **Operator** (`operator({ source, start })`): the one way to build a
  combinator. `start` gets the output's **sink** (`send`, and `end` with any
  outcome, which also stops it hearing the source) and returns how it hears
  the source, and what closing the output releases. It runs under the
  source's panic runtime. Every built-in combinator is one.
- **Sum**, **merge** (`merge`): fan-in: many receivers into one, interleaved
  in arrival order. It needs no policy for values, so it can't glitch.
- **Scheduler** (`Scheduler`, `realScheduler()`): a clock and a cancelable
  deferral, always passed in, never a module-level default. A delay that is
  negative or not finite panics with a `nun/InvalidDelay` issue.
- **Virtual time** (`VirtualScheduler`): a scheduler whose clock moves only
  as `run()` drains its queue, synchronously, which nun's synchronous
  internals make deterministic.
- **Envelope** (`Envelope`, `stamp`, `unwrap`): user-level metadata around a
  bare payload: its position (`seq`) and time. The kernel never sees one.
