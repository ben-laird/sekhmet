---
id: D246
title: '`debounce`''s terminals'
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
aliases: ["nun P13"]
---

# D246: `debounce`'s terminals

_Confirmed by D8 (2026-12-08), with `Failed` read as an `Err` end._

On `Done` or `Closed`, a value still waiting passes first, then the terminal
(as RxJS does on completion). On `Failed` or `Panicked`, a waiting value is
dropped (likewise). Closing the debounced receiver cancels its wait. Its options are
one object, `debounce({ delay, scheduler })`.

