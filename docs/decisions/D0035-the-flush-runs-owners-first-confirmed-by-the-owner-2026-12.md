---
id: D35
title: 'The flush runs owners first (confirmed by the owner, 2026-12-13)'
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
aliases: ["atum P25"]
---

# D35: The flush runs owners first (confirmed by the owner, 2026-12-13)

An effect made inside another's run is owned by that run, and the owner's
next run disposes it. As first built, the flush ran a pass in the order
effects were marked, so a child marked before its owner (a `batch` that
clears the name, then the login) ran once on the change its owner was about
to dispose it for: a greeting greeted the name a logout cleared, a
half-updated pair across owner and child. `tests/owner-ordering.test.ts`
pins it, and failed before the fix.

Now each queued work knows the work of the effect that owns it
(`QueuedWork.owner`, `undefined` under a `root`, read from the realm's
frame as `ownerWork`). Before running a work, the flush walks its owners
and runs every one that is queued, outermost first (Solid's `runTop`); a
pass skips its own later entry for an owner it ran early. A queued owner
marked by an effect earlier in the same pass (its entry waits in the next
pass) runs early too, so the rule holds across passes, not just within
one. A child the owner's re-run disposed does nothing; one it kept (the
owner validated `Clean`, or didn't make it again) runs after it.

The walk costs nothing while no owner is queued (fixed after review,
2026-12-13: as first built, every queued work walked its whole owner
chain, so 2,000 leaves under an 800-deep chain spent most of a flush
walking). Each owner's work counts the live works it owns (`adopt`,
released when the owned work ends), and the realm's flush counts the
works that are queued and own something (`queuedOwners`), kept in step by
every change to an owner's queued flag, a rollback's restore included.
While that count is zero, no work can have a queued owner, so a pass runs
each work without walking up. With the walk gone, the depth cost left in
that probe is `@sekhmet/lifetime`'s: a child lifetime under an 800-deep
chain costs about 18 times one under a root.

The alternative was to sort each pass by owner depth: simpler, but blind
to an owner marked during the pass, and it reorders unrelated effects.
Confirmed by the owner (2026-12-13): owners are found by walking up from
each work (`runTop`-style), not by sorting by depth. The count of queued
owners only skips that walk when it can find nothing; what it finds, and
the order it runs them in, are unchanged.

