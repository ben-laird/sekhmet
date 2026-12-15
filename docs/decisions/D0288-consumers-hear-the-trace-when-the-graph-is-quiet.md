---
id: D288
title: Consumers hear the trace when the graph is quiet
status: accepted
date: 2026-12-14
decision-makers: []
scope: thoth
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["thoth T8"]
---

# D288: Consumers hear the trace when the graph is quiet

_Built 2026-12-13 (#356, phase 2), as T5's recommendation; confirmed by the owner (2026-12-14, #373)._

- **`trace.receiver()`** hands out a new main nun `Receiver<TraceEvent>`
  on each call, over an untraced channel of the recorder's, in order.
  _Corrected 2026-12-14 (owner, #362):_ it hears what is delivered after
  its first `subscribe`, not after `trace.receiver()`, since a channel
  keeps nothing for a subscriber still to come; so a receiver made inside
  a delivery of a traced node can hear `end` records whose `begin` it
  never heard.
- **The recorder lets go of an unobserved consumer** (owner, 2026-12-14,
  #362). The receiver is the channel's `closeWhenUnobserved()` view, so
  once every subscription to it has ended (unsubscribed, or detached for
  throwing) it closes, and the recorder drops its outlet and closes the
  channel; a later `subscribe` hears only its end (call `trace.receiver()`
  again). Closing it does the same. Before, the recorder dropped an outlet
  only when its send was refused, so a receiver whose subscribers had all
  left was fed for as long as the recorder lived. A receiver never
  subscribed at all is still fed, into a channel nobody hears, until it
  is closed.
- **Recording is synchronous; delivery waits for quiet.** An event is
  logged as it happens, and queued for consumers. The queue drains only
  when no span is open: after an instant recorded outside any span (an
  `Opened`, a `Mark`), and when an outermost span ends. So a consumer
  never runs inside a delivery of this recorder's nodes, or inside a
  send before its signal is posted (the reason a send is a span, nun
  R31), and a later atum compute won't track a consumer's reads.
- **Quiet is per recorder** (owner, 2026-12-13, after the phase 0-3
  review, which found the first wording, "never inside a nun delivery or
  a send", too broad). The recorder sees only the spans of the nodes it
  traces, so by default a consumer can run inside the delivery of an
  untraced node, or of one another recorder traces, whose observer sent
  into a traced node; and with one recorder it runs inside
  `sender.send`, once that send's own deliveries have finished, before
  `send` returns. The promise is "quiet with respect to this recorder's
  traced nodes", and `Trace.receiver`'s TSDoc says so.
- **An optional scheduler defers the drain** (owner, 2026-12-13):
  `tracing({ panics, scheduler? })` takes a nun `Scheduler`
  (`realScheduler()`, `VirtualScheduler`). Given one, a quiet moment
  schedules one task (`delay: 0`) instead of draining, and the task
  drains what is queued, so a consumer never runs inside any delivery,
  traced or not; a task that finds a span open leaves the queue for the
  next quiet moment's task. The return type is the same either way. The
  use cases: a devtools consumer that renders into the app's own realm
  (an atum realm or a UI framework that must not see a write mid-flush),
  a consumer that sends into an untraced part of the graph, or one that
  must never lengthen a `send` call; with a `VirtualScheduler`, a test
  decides when the consumers hear the trace.
- **Trampolined.** Events a consumer causes (a send into a traced
  channel) are recorded at once and queued behind the batch it is
  hearing, never delivered to it recursively; the drain that is running
  delivers them, in order.
- **Isolated.** The channel is a nun channel built with the recorder's
  `panics`, so a consumer that throws is reported once and detached (nun
  P11), and the other consumers, and the traced graph, carry on.
- **Free when nobody listens:** with no receiver open the recorder queues
  nothing, and a receiver whose subscriptions have all ended is dropped
  (above). A receiver asked for and never subscribed costs a send per
  event until it is closed.
- **A receiver is a view, but of the trace, not of the graph.** T3 says
  nothing reachable from the trace's read side is a node or a view; the
  receiver `receiver()` returns is a view of the recorder's own,
  untraced channel, whose values are trace events, so it leads to no node
  of the traced graph. Read T3's rule as "no access to the traced graph";
  confirmed by the owner (2026-12-14, #373).

