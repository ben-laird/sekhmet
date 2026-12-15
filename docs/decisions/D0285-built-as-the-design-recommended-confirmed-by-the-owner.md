---
id: D285
title: 'Built as the design recommended, confirmed by the owner'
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
aliases: ["thoth T5"]
---

# D285: Built as the design recommended, confirmed by the owner

_Every choice below, and those flagged in T6 to T9, confirmed by the owner (2026-12-14, #373)._

_Built 2026-12-13 (#356)._ The owner asked for these to be built as the
design recommends and flagged here:

- **Causes:** `parent` from a span stack, plus explicit `causes` where
  pushing and nesting differ (design question 2).
- **Delivery to consumers:** buffered, and drained when the graph is quiet,
  through an untraced nun receiver (question 3).
- **Values:** opt-in through `tracing({ values })` (question 4; phase 7).
- **Ids:** dense numbers per recorder, in timeline order (question 6).
- **Halves:** `tracing({ panics })` returns `{ tracer, trace }`, as
  `channel` does (question 7).
- **Several recorders:** an operator inherits its primary source's tracer,
  the same rule as its `panics` (question 8).
- **Timers are roots** for now: a timer firing has no cause (question 12).
- **The log is unbounded**, with `keep?` for a ring buffer (question 13).

The fixes after the phase 0-3 review (2026-12-13) settled four questions
with the owner (nun drives spans itself, a throwing tracer is isolated
and reported, quiet is per recorder with an optional scheduler, and
records freeze all the way down) and built these choices the owner
hadn't decided; each is confirmed by the owner (2026-12-14, #373):

- **`Sent` stays a span,** now driven by nun with `begin` and `end`
  (nun R31), not an instant.
- **`end({ of, aborted })` takes one object,** per the named-arguments
  rule, with `aborted` required: nun always knows it. The review sketched
  `end(id, { aborted? })`.
- **`open(describe)` keeps its callback:** `describe` only builds a
  record and reaches no node, so it can't call into nun. The
  alternative, `open()` returning an id and an `Opened` fact after it,
  makes two calls of one.
- **A tracer that threw is still called,** each throw reported (nun
  R31).
- **An `end` out of order panics** with `thoth/NotInnermostSpan` and
  records nothing (T7).
- **The recorder freezes the records,** not nun's constructors or
  gen-main's `fromMini`, so other enums are untouched (T3).
- **A scheduled drain that finds a span open waits** for the next quiet
  moment's task (T8).
- T6, T8's last bullet and T9's `identify` were already flagged.

