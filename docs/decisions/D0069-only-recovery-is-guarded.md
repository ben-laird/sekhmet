---
id: D69
title: Only `Recovery` is guarded
status: accepted
date: 2026-11-21
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#3"]
---

# D69: Only `Recovery` is guarded

Plain async functions are adapted with `@sekhmet/issue`'s `fromPromise` or
`sync` first, so one path handles every outcome, panics included.

- **Alternative:** a `breaker.call(fn)` for `() => PromiseLike<Result>`.

