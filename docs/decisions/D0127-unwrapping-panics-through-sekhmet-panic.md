---
id: D127
title: Unwrapping panics through `@sekhmet/panic`
status: superseded
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D138]
amends: []
amended_by: []
tags: []
aliases: ["issue#14"]
---

# D127: Unwrapping panics through `@sekhmet/panic`

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164): the API it names is removed._

A failing `expectResidue`/`unwrapResidue` and an attempt's `expect`,
`unwrap`, `expectFailed` and `unwrapFailed` throw a `Panic` (via `panic()`)
with the issue or attempt as its cause, and the messages follow Option's and
Result's (`"Issue unwrap failed!"`, `"Attempt unwrap failed!"`). Option and
Result throw a plain `Error`; a `Panic` is an `Error`, so `assertThrows(…,
Error, …)` holds for both.

