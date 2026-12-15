---
id: D160
title: '`JobEnd` gets the full `expect…`/`unwrap…` set (owner decided, 2026-11-30)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#19"]
---

# D160: `JobEnd` gets the full `expect…`/`unwrap…` set (owner decided, 2026-11-30)

Per #110's "Decided: unwraps", every variant of `JobEnd` that holds a
payload gets the `expect…`/`unwrap…` set. `Succeeded` is the primary
variant, as `Result`'s `Ok` is, so its forms are bare and pair with the
bare `map`: `expect`, `unwrap`, `unwrapOr` and `unwrapOrElse`. `Failed` and
`Blocked` take their variant's name (the patterns skill, "A variant has one
name"): `expectFailed`, `unwrapFailed`, `unwrapFailedOr`,
`unwrapFailedOrElse`, and the same for `Blocked`, as `Result` has
`expectErr`/`unwrapErr`. `Skipped` and `Canceled` hold nothing, so they
have none. _The first cut named `Succeeded`'s set `expectSucceeded`, … too;
the owner made `Succeeded` primary on #231, 2026-11-30._ The
`…OrElse` fallback is given the outcome (a main `JobEnd` in main). They live
in `@sekhmet/job/end/mini/unwrap`, and as methods on the main `JobEnd`. The
group helpers `isPassing`, `isFailing`, `isHealthy`, `isUnhealthy` and
`unmet` stay: they span variants.

