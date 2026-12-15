---
id: D202
title: '`merge`''s error policy is `onErr: "stop" | "drain"` (amends D8)'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D195]
amended_by: [D221]
tags: []
aliases: ["nun R3"]
---

# D202: `merge`'s error policy is `onErr: "stop" | "drain"` (amends D8)

- `"stop"`, the default: an arm's `Err` ends the merge at once.
- `"drain"`: an arm that errs retires; once every arm has ended, the merge
  ends with the first `Err` it retired, so the order the arms end in
  doesn't change the end, and the error isn't lost.
- A `Panicked` always ends the merge at once.

