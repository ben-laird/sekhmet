---
kind: reference
---

# Glossary

The terms of `@sekhmet/thoth`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Option`](../../../docs/glossary.md#option) and
[`Panic`](../../../docs/glossary.md#panic), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here. nun's
side of the protocol (the `Tracer`, `NunRecord`, subject and event ids) is
in [nun's glossary](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/docs/glossary.md#tracing).

## Tracing

- **Trace** (`Trace`): the read side of a recorder: the events recorded so
  far (`events()`), in program order, and marks to slice them on
  (`mark(label)`, `since(mark)`). It can't record what traced code did.
- **Tracer** (`Tracer`, from `@sekhmet/nun/trace`): the write side,
  handed to the code being watched (`channel({ panics, tracer })`). It
  records; it can't read.
- **Recorder** (`tracing({ panics, keep?, scheduler? })`, `Tracing`): what keeps a
  trace: a log, a stack of open spans and two id counters, held in the
  value `tracing()` returns, which hands out the two halves,
  `{ tracer, trace }`. A `keep` that isn't a whole number of at least 1
  panics with a `thoth/InvalidKeep` issue, and an `end` that names a span
  other than the innermost open one panics with `thoth/NotInnermostSpan`,
  recording nothing.

- **Consumer** (`trace.receiver()`): whatever subscribes to a receiver of
  the trace's events. It hears what is delivered after its first
  `subscribe` (not after it asked), in order, once the graph is quiet,
  through an untraced nun channel built with the recorder's `panics`, so
  one that throws is reported and detached alone. One made inside a
  delivery of a traced node can hear `end` records whose `begin` it never
  heard. Once every subscription to the receiver has ended, it closes and
  the recorder stops feeding it; a receiver never subscribed is fed until
  it is closed.
- **Quiet**: no span of the recorder's own nodes open. Consumers hear
  the trace only then: after an event recorded outside any span, or when
  an outermost span ends, never in the middle of a send or a delivery of
  a node the recorder traces. Quiet is per recorder: a consumer can still
  run inside an untraced node's delivery, or another recorder's, that
  sent into a traced node, and with one recorder it runs inside
  `sender.send`, once the send's deliveries are over. Events a consumer
  causes queue behind the batch it is hearing.
- **Scheduler** (`tracing({ panics, scheduler })`): a nun `Scheduler`
  the consumers' drain waits for: a quiet moment schedules a task, and
  the task delivers what is queued, so a consumer never runs inside any
  delivery at all.

## Events

- **Trace event** (`TraceEvent`): one entry in a trace, a frozen plain
  object: its envelope (`id`, `phase`, `parent?`, `causes`) around a
  `record`. It survives `JSON.stringify`.
- **Envelope**: an event's place in the timeline and in the causal
  graph: its `id`, `phase`, `parent` and `causes`, the same for every
  record.
- **Record** (`TraceRecord`): what happened, an enum structured like
  `Option` with a `toJSON`: nun's `NunRecord`, or thoth's own
  `ThothRecord`.
- **Phase** (`Phase`): `"instant"` for an event with no duration, or the
  `"begin"` or `"end"` of a span.
- **Span**: work between a begin event and an end event; everything
  recorded during it has it as its parent. Its end's record is
  `End({ of, aborted })`, `aborted` when the work threw.
- **Parent** (`parent`): the begin of the innermost span open when the
  event was recorded: what it happened inside.
- **Causes** (`causes`): what pushed the event, where that isn't its
  parent: a delivery names the send that queued it, though a queued
  delivery runs later, inside another span. Empty for a root.
- **Mark** (`trace.mark(label)`, `Mark({ label })`): a label you put in
  the trace, to slice it on with `since`.
- **Event id**, **subject id**: dense from 1 per recorder, in timeline
  order: events in one sequence, subjects (nodes) in another.

## The graph

- **Traced graph** (`graph(events)`, `TraceGraph`): the nodes and links a
  trace describes, folded from its topology records: every node opened,
  and the links live at the end of the events given.
- **Trace node** (`TraceNode`): `{ id, label?, finished }`, from an
  `Opened` record and, once it finished, a `Finished` one.
- **Trace link** (`TraceLink`): `{ from, to }`, from the node read to the
  node reading it, between a `Linked` and its `Unlinked`.
- **Id of a handle** (`trace.idOf(handle)`): the subject id of the node a
  nun graph handle represents, of either form, as a main `Option`; `None`
  for a node this recorder doesn't trace.
