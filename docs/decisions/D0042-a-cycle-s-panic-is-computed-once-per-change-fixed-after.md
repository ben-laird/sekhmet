---
id: D42
title: 'A cycle''s panic is computed once per change (fixed after review, 2026-12-13)'
status: accepted
date: 2026-12-13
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
aliases: ["atum P32"]
---

# D42: A cycle's panic is computed once per change (fixed after review, 2026-12-13)

Confirmed by the owner (2026-12-14, #373).

As first built, a memo that read itself, or two memos in a cycle, cached
the `atum/CircularMemo` panic but kept the edge its circular read made (a
read is tracked even when it throws, P8, and P30 keeps a panicking run's
reads). The next validation walked that edge back into the memo, refresh
into validation into refresh, until the stack overflowed, each frame
recomputing and reporting: 2,513 computes and reports for one read of a
self-reading memo after an unrelated write, where base computed once.
`src/memo.test.ts` pins both cases and failed before the fix.

Now a memo marks itself `validating` while it pulls its sources (its
`computing` flag already covered its compute), and:

- **Validation that reaches it again returns its cache,** and the outer
  refresh decides: nothing in a cycle changed unless something outside it
  did.
- **A compute that reads it while it validates is a cycle,** and panics
  with `atum/CircularMemo`, as a read while it computes always did, rather
  than computing from a cache about to change.
- **An edge read from it mid-refresh takes its settled version** (the
  memo's `cycle` list, given its version as its refresh ends): read while
  it computed or validated, the edge saw a version about to move on, and
  would count as changed forever. So the cycle's edges stay, and a change
  to a source the cycle read (the flag that makes it a cycle) recomputes
  it and lets it recover, while an unrelated write computes nothing.

The alternative, never tracking a read that raised `atum/CircularMemo`,
fixes the self-read but leaves the second memo of a two-memo cycle with no
edge to the first, so it would serve its panic forever after the cycle
broke.

A cycle whose memo catches the circular panic settles by read order
(found in review, 2026-12-14): in `a = try b catch 0` and `b = a + 1`,
reading `a` first settles `a` at `0` and leaves `b` with
`atum/CircularMemo`, while reading `b` first settles `b` at `1` and `a`
at `0`. Each keeps what it settled until a source outside the cycle
changes. The README lists it under "Not yet".

