---
id: D305
title: 'The guards check the info''s types (owner, 2026-12-03, #164)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: workflow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["workflow#7"]
---

# D305: The guards check the info's types (owner, 2026-12-03, #164)

Each guard checks every field of its info record against the type the record
declares, read once from the `readIssue` snapshot inside the same
`try`/`catch`: `TodoInfo`'s `description` is a string or `undefined`, its
`subtasks` an array of subtasks (a string `description`, and a boolean
`complete` or none), its `trackingUrl` a `URL` or `undefined`;
`UnreachableInfo`'s `value` may be absent or anything, and its `issueUrl` is a
`URL` or `undefined`; `InvariantInfo`'s `check` is a check of a known `kind`
with that kind's fields (`defined`'s `absent` one of its three modes, and its
`value` `null` or `undefined`), its `expectedBehavior` a string.

- **Declarative:** each record is described once as data (an `InfoShape`:
  string, boolean, URL, literal, or-undefined, array, record with optional
  fields, tagged record), next to its type, and one function,
  `matchesShape`, interprets every description. A record's fields are
  typed `satisfies Record<keyof XInfo, InfoField>`, so adding a field to a
  record without describing it is a compile error.
- **Why:** a guard's narrowing is a promise about every field a caller can
  read; checking the keys alone (decision 5) let a hand-built
  `subtasks: null` through, and `value().subtasks.length` then threw.
- **Cost:** a guard now walks a todo's whole checklist, linear in its
  length. Guards run on caught panics, where that is negligible.
- **Not checked:** a field typed `unknown` (an impossible value, a
  condition, `actual` and `expected`), which anything satisfies; and a `URL`
  from another realm, which fails `instanceof URL` and so fails the guard.
- _(Superseded by [decision 8](D0306-info-accessors-replace-the-guards-owner-2026-12-13-346.md):
  the info accessors make the same type checks, and return `None` where a
  guard returned false.)_

