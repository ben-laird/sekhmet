---
id: D221
title: 'A merge ends when its primary arms end (owner, 2026-12-12, #340; amends D8, R3)'
status: accepted
date: 2026-12-12
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D195, D202]
amended_by: []
tags: []
aliases: ["nun R24"]
---

# D221: A merge ends when its primary arms end (owner, 2026-12-12, #340; amends D8, R3)

Round 4's dogfood (E2) merged metrics, spans and the exporters' own
self-metrics, which the exporters send while draining. A merge ended only
when its last arm did, and the feedback arm's sender could close only
once the exporters had drained, after the merge ended. Adopted into the
app, its last values were refused; not adopted, shutdown never resolved.
R17's rule can't break the cycle: the producer the merge waits on is the
consumer itself.

- **Primary and secondary arms** (owner). A primary arm keeps the merge
  going: the merge ends when its last primary does, with the primaries'
  end as D8 and R3 decide it. A secondary arm is heard while a primary is
  live; when the primaries end, the merge unsubscribes from it and never
  closes it (R21: a merge owns none of its arms). What it carries after
  that reaches nobody, and the send is `Ok` (#322).
- **The loss is the trade, documented** (owner). A consumer that handles
  values synchronously sends its feedback before the primaries' end
  reaches the merge, so nothing is lost. An async consumer (`for await`
  over `values()`) still holds buffered values when the merge ends, and
  the feedback it sends for them is dropped, as telemetry SDKs drop what
  comes after their final flush. Re-running E2 with the feedback arm
  secondary: shutdown resolves, adopted or not; "x" is heard and
  "x shipped" isn't. `packages/nun/tests/feedback-merge.test.ts` pins
  both shapes, and `packages/nun/docs/feedback-loops.md` teaches them.
  Ruled out: closing the secondaries at the end, so a late send is refused
  (visible, still lost, and against R21); ending on quiescence, which
  needs the consumer to report that it has caught up (only the consumer
  knows it holds no value), coupling merge to the async edge.
- **The API is an array of arms** (owner: each arm an object holding the
  input and a string marker). An input is a bare receiver, a primary, or
  a `MergeArm`, `{ input, mode }`, with `mode: MergeMode` (`"primary" |
  "secondary"`): `a.merge([b, { input: feedback, mode: "secondary" }])`.
  `self` is always primary, so a merge never has none.
- **The end type comes from the primary arms only** (owner): `MergeEnd`
  maps a secondary arm to `never`, `MergeValue` reads every arm's values,
  and `const` inference keeps each `mode` a literal. It is sound because a
  secondary's ends never become the merge's (below), and a panic's payload
  is `unknown`.
- **the arms sit beside the existing forms, not in
  place of them.** A bare receiver stays a valid input, so
  `a.merge([b, c])` and `{ inputs, onErr }` are unchanged and every
  existing call compiles; the arm object is only needed to say
  `"secondary"`. The alternative, a clean break to arm objects only, makes
  the common case `a.merge([{ input: b, mode: "primary" }])` for no gain.
- **`mode` is required on an arm object.** An object
  with only `input` says nothing a bare receiver doesn't; `"primary"` is
  allowed, so a list of arms built from data can spell each mode out.
- **`onErr` stays merge-wide, on `{ inputs, onErr }`,
  and is about primary arms only.** `"drain"` waits for every primary
  arm, then ends with the first `Err` it retired. A per-arm `onErr` was
  ruled out: what `"drain"` waits for is the whole merge's.
- **a secondary arm's clean or `Err` end retires only
  that arm,** under either `onErr`; its error is not the merge's (its type
  isn't in the end type). A feedback stream whose failures matter sends
  `Result`s as values. **Its panic ends the merge at once** (`forward`, the
  payload untouched), as any arm's: a panic is a bug, not an end.
- **Order:** the merge subscribes `self`, then its primary arms, then its
  secondary arms, each group in the order given, so of primaries that had
  already ended, the last one's replayed end is the merge's, as before.
- **Main:** generated from mini's signature (`deno task gen:main`), with
  `MergeArm`, `MergeInput`, `MergeMode`, `MergeValue` and `MergeEnd`
  re-exported.
- **Open question (owner): R17 with several producers.** Porting the
  dogfood found that "hang the wait on the producer" holds for one
  producer only. A consumer of a merge of two senders, both adopted by the
  app (spans, then metrics), with its wait deferred on each in turn:
  `wait hung on metrics: still pending after 100ms`,
  `wait hung on spans: resolved`,
  `wait hung on app-after-adopt: still pending after 100ms`. Teardown is
  last in, first out, so a wait on any producer but the last torn down
  runs while the merge is still live. The README and the guide say so,
  and that "either order" holds for a single producer; no fix is built.
  Tracked as #343.
- **Confirmed by the owner (2026-12-12, #340):** the arm objects sit
  beside the existing forms, `mode` is required on an arm object, `onErr`
  is merge-wide and about primary arms only, and a secondary's clean or
  `Err` end retires only that arm while its panic ends the merge.

