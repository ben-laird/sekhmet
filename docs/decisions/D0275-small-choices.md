---
id: D275
title: Small choices
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#9"]
---

# D275: Small choices

_Implemented 2026-12-12; confirmed by the owner on 2026-12-12 (#345)._

- **`tx.depth()` counts from `0`:** the outermost is depth `0`, a savepoint
  inside it `1`. A settled handle still answers `depth()`.
- **A participant factory that throws** propagates through `enlist` into the
  body, so the body throws and the transaction rolls back; the key isn't
  recorded. The key is recorded before the factory runs (and given back if
  it throws), so a factory that enlists its own key again does nothing
  rather than registering a second rollback (found by review,
  2026-12-12).
- **The context is a `Struct` of closures** (`TransactionContextParams`:
  `transact`, `current` and `rollingBack`), so its stack lives in no field
  anyone can read.
- **Its cross-package types need no allowlist.** The API names enum's
  `Result`, `Option` and `Enum` types, primordials' `Struct` and issue's
  `Issue`, which seshat doesn't re-export. The owner accepted an allowlist
  for them (2026-12-12), but none was ever added: doc lint runs once over
  every package's export set, so a type a sibling package exports counts
  as exported, as it does on JSR.

