---
id: D230
title: 'A node reports to a tracer it is given (owner, 2026-12-13, #356)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun R31"]
---

# D230: A node reports to a tracer it is given (owner, 2026-12-13, #356)

A handle (R27) reads the graph as it is now; a debug layer wants what it
did, in order, and why. The owner fixed the frame in #356: a trace as
data, an opt-in tracer passed in that costs nothing when absent, a new
package that keeps the log (`@sekhmet/thoth`), and R27's rule,
representations, never access. Amended per phase of #356.

- **nun defines the protocol and only calls it.** `@sekhmet/nun/trace`
  holds `Tracer<in E = NunRecord>`: `open(describe)` registers a subject
  and returns its id (the tracer picks the id, and records what
  `describe(id)` builds), `fact({ record, causes? })` records an instant,
  `begin({ record, causes? })` records a span's begin and returns its id,
  and `end({ of, aborted })` records its end. Contravariant in its record
  type, so a tracer of atum's records and nun's is a tracer of nun's. nun
  never reads a trace or holds a log.
- **nun keeps its work in its own hands** (owner, #357's two tiers,
  amended after the phase 0-3 review, 2026-12-13). The protocol first had
  `span({ record, run, causes? })`, handing the tracer a closure that
  posted or broadcast the signal: a tracer could keep it and call it
  again (a review probe made an observer hear one value three times) or
  never call it (the signal was lost). Now nun calls `begin`, does the
  work itself, and calls `end` in a `finally`, `aborted` when the work
  threw, so spans end innermost first. Nothing nun hands a tracer can
  call into nun: records are data, `describe` only builds a record, and a
  handle is a representation. An inspection protocol has no break-glass.
- **A throwing tracer is isolated and reported** (owner, 2026-12-13,
  after the phase 0-3 review). A tracer that threw used to leave nun's
  state half changed: a `done()` whose `Sent` threw set the end but
  never delivered it, a throwing `Delivery` lost its signal (and, for an
  end, the finish), a throwing `Finished` escaped `done()` before the
  watchers were told, and a throwing `Linked` escaped `subscribe` with
  the operator attached and no handle to it. Now every tracer call runs
  under the node's `panics`, as an observer does: a throw is reported as
  `nun/TracerThrew` (its issue's value `{ call, cause }`: the member,
  `open`, `fact`, `begin`, `end` or `identify`, and what it threw), and
  nun finishes its own state change. A `begin` that threw has no id, so
  its `end` isn't called, and its send's slot in the FIFO is empty, so
  the deliveries after it still name their own sends; a node whose
  `open` threw has no subject id and runs untraced.
- **A tracer that threw is still called** (agent's choice, confirmed by the owner (2026-12-14, #373),
  with thoth T5). An observer that throws is detached because it is one
  listener of many; a tracer is the node's whole trace, and dropping it
  mid-span would leave a recorder's span open forever (thoth's quiet
  would never come). So nun keeps calling it and reports each throw: a
  tracer that always throws reports about two panics per send, loud by
  design, since the fix is in the tracer.
- **Records are a repo enum** (owner, 2026-12-13): `NunRecord`
  (`@sekhmet/nun/trace-record`, main/mini, main generated), structured
  like `Option`, with a `toJSON` method on the mini class that writes its
  kind beside its fields, so a record survives `JSON.stringify`. It lives
  in nun because nun builds and emits it. Its variants are
  `Opened({ subject, label? })`, `Sent({ node, signal })`,
  `Delivery({ node, signal, observers })` (phase 1), and
  `Linked({ from, to })`, `Unlinked({ from, to })` and
  `Finished({ node })` (phase 3), `signal` being `"Next"` or
  `"Ended"`: a trace carries no values unless asked (thoth T5).
- **Nothing a tracer is handed grants access** (owner, #357): records are
  plain data and subject ids, never a node, view, subscription, observer
  or internal key.
- **How a tracer reaches a node.** `channel({ panics, tracer?, label? })`,
  mini and main, passes it to the kernel, which opens the node (`Opened`)
  as it is built. A receiver's params hold its node's tracer under an
  internal key (`TRACER`), so an operator built over it (`operate`) is
  traced by the same tracer, as it inherits its `panics`; `merge` and the
  flattens inherit their first (primary) source's (thoth T5). Reaching the
  tracer through `getStructParams` is the documented break-glass (thoth
  T3). _Superseded by R32 (#357): the tracer is in the receiver's sealed
  kernel, and nothing a user holds reaches it._ A presence stream's node is never traced (R27: it is invisible).
- **A send is a span, and its delivery names it.** A traced node wraps
  each send it takes in a `Sent` span, and each delivery in a `Delivery`
  span whose `causes` is that send. A delivery that runs at once nests in
  its send; one queued behind another delivery (a send from inside a
  delivery) runs later, inside whatever span the drain is in, and still
  names its own send: while traced, the node keeps a FIFO of the ids of
  the sends in its mailbox (`NodeTrace.sent`), shifted as each signal is
  delivered. _Departs from the design_, which made `Sent` an instant: an
  instant send recorded outside any span leaves the trace quiet for a
  moment before its delivery begins, and thoth delivers to consumers when
  the trace is quiet (thoth T8), so a consumer would run inside `deliver`,
  before the signal is posted, and a send from it would overtake the one
  being made. As a span, the send and its delivery are one unit.
  _Amended after the phase 0-3 review (2026-12-13):_ an observer that
  attaches to a node whose end was delivered hears the end at once, and
  a replaying node greets each new observer with its latest value; both
  were untraced. Each is now a `Delivery` span to that one observer
  (`observers: 1`), caused by the send it hears: the node keeps the id of
  its end's send, and of its latest value's, in its `NodeTrace`. This
  covers an operator that ended as it was built (`operate`'s `ended`). `Sent`
  stays a span under `begin`/`end`: nun now drives it, posting between
  the two.
- **The topology is traced where the kernel records a link** (phase 3,
  #344's deferred option C as records): as an observer that feeds
  another node attaches, the node it reads records
  `Linked({ from, to })` (from itself to the reader), and `Unlinked` as
  it detaches; a node records `Finished({ node })` as it finishes (ended,
  its last observer gone). A link is recorded only when both nodes report
  to the same tracer (`Feed.subject(tracer)`, internal), since another
  recorder's ids mean nothing here. Topology facts nest in whatever span
  is open, a `Delivery` for a close heard mid-delivery.
- **A tracer may name handles** (phase 3): `Tracer.identify({ subject,
  handle })`, optional, is called as a node builds a graph handle of
  either form (R27 builds each once, on first ask), so a recorder can map
  a handle to its subject id with no module state. A handle is a
  representation, so handing it over grants nothing; thoth T9 records the
  alternatives. Confirmed by the owner (2026-12-14, #373), with thoth T9.
- **The cost when untraced:** one field per node, and one `undefined`
  check per send and per delivery, on a field already loaded. A bench of
  1,000 sends through a `map` to a subscriber, and of 1,000 sends to a
  channel nobody hears, measured the same before and after (within 1-3%,
  run to run). No `deno bench` is checked in: the gate runs none.

