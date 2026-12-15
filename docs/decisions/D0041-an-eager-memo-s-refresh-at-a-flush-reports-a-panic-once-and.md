---
id: D41
title: 'An eager memo''s refresh at a flush reports a panic once, and never rethrows it (confirmed by the owner, 2026-12-13)'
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
aliases: ["atum P31"]
---

# D41: An eager memo's refresh at a flush reports a panic once, and never rethrows it (confirmed by the owner, 2026-12-13)

Its queued refresh brings the memo up to date without reading the outcome
(`refreshMemo` in `src/graph.ts`), so a compute that throws at a flush is
reported once by the memo's own boundary, cached, and the flush goes on;
the refresh rethrows nothing, so nothing reaches the flush or another
boundary. The refresh keeps its own `catchUnwind` only for a throw that
escapes the memo's boundary. A later read, an effect's or anyone's, meets
the cached panic with no recompute and no report. A first compute that
throws, at the `eagerMemo` call, is cached and reported the same way, then
rethrown to the caller, disposing the memo, as P26 had it.

