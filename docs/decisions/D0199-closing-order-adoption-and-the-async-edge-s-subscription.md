---
id: D199
title: 'Closing order, adoption and the async edge''s subscription'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun F8", "nun F9", "nun F10"]
---

# D199: Closing order, adoption and the async edge's subscription

- **F8:** `channel()` still returns `{ sender, receiver }` only. Bind the
  receiver first and the sender second with `using`, so the sender closes
  first and subscribers hear `Closed({ by: "sender" })`; the lifecycles
  scenario pins it, and the README says so.
- **F9:** every view's and subscription's lifetime is
  `Lifetime<undefined, undefined>`, so adopting one takes
  `fromParent: () => undefined`, with no annotation. Since #327 it is a
  plain `Lifetime` (lifetime's `void` defaults), ended with `end()`, and
  adopting one still takes `fromParent: () => undefined`.
- **F10:** `values()` subscribes when it is called, not when the loop
  starts (D5); the README and glossary say so.

