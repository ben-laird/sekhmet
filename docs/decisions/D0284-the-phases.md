---
id: D284
title: The phases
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
aliases: ["thoth T4"]
---

# D284: The phases

_Decided by the owner on 2026-12-13 (#356)._ The design's plan is built in
order, each phase its own commit, shown by a test:

0. The scaffold and this record.
1. nun's protocol and the recorder: a send through `map` traces
   `Sent → Delivery → Sent → Delivery`, each delivery naming its send.
2. Delivery to consumers when the graph is quiet: `trace.receiver()`.
3. The topology (#344's deferred option C as trace records): `Opened`,
   `Linked`, `Unlinked` and `Finished`; `graph(events)` and
   `trace.idOf(handle)`.

Later runs: atum's protocol (phase 4), transactions and failures with
seshat's rollback reason (phase 5), the detectors (phase 6), and values and
time (phase 7).

