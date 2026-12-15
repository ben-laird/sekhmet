---
id: D13
title: A runaway flush drops its queue and resets the dropped effects
status: accepted
date: 2026-12-12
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
aliases: ["atum P3"]
---

# D13: A runaway flush drops its queue and resets the dropped effects

Owner-confirmed (2026-12-12). At the cap, the flush empties its queue, resets
each dropped effect so a later change queues it again, and panics with
`atum/RunawayFlush` to whoever triggered the flush: the writer, or the
caller of `scheduleFlush`'s callback. The alternative was to end every
dropped effect `Panicked` with the runaway panic, which isolates the cycle
but reports one panic in several places.

How the reset works (fixed after review): an effect queues once until it
runs (a `queued` flag), and a memo forwards one mark until a read refreshes
it (a `forwarded` flag), rather than either acting only on its move from
`Clean`. A dropped effect keeps the color it was marked with, clears
`queued`, and clears `forwarded` on every marked memo upstream of it, so no
memo is left marked with no one to pull it, and the next write reaches the
effect. Keeping the color, rather than going back to `Clean`, is
owner-confirmed (2026-12-12): the effect's next run recomputes for the
change it missed.

