---
id: D43
title: 'A cycle nothing outside observes detaches (fixed after review, 2026-12-14)'
status: accepted
date: 2026-12-14
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P34"]
---

# D43: A cycle nothing outside observes detaches (fixed after review, 2026-12-14)

Confirmed by the owner (2026-12-14, #373).

Found in review (#362): a memo detached only when its observer count
fell to zero, and a cycle's own edges (P30 keeps a throwing read's edge,
P32 keeps the cycle's) count as observers. So a cycle that was ever
observed stayed attached for good once its last effect ended, listening
to its sources: a self-reading memo, two memos in a cycle, and an eager
memo in a cycle through a lazy one once its owner ended.

Now a memo that loses an observer with others left checks whether every
one left is an edge from a memo in its own cycle (the attached memos it
reaches through its sources and that reach it back), with no member
pinned by an owner. If so, the whole cycle detaches together, keeping
its caches, so P32's guarantees hold detached as they do attached:
computed and reported once per change, recovered once a source the
cycle read breaks it. An observer outside the cycle keeps it attached.
The check walks the memo's attached sources only when it keeps an
observer, so a memo losing its last observer costs what it did.
`tests/lazy-detach.test.ts` counts the three cases through each
reader's `meta.node().listeners()`, and failed before the fix. The
alternative, not counting a memo's edges to itself, misses a cycle of
two or more.

