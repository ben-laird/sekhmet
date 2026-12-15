---
id: D159
title: '`JobEnd`''s accessors are named after their variant (owner decided, 2026-11-30)'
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
aliases: ["job#18"]
---

# D159: `JobEnd`'s accessors are named after their variant (owner decided, 2026-11-30)

Each accessor is the camelCase of the variant it reads, as `Result`'s
`ok` and `err` are and as `JobEvent`'s already were (the patterns skill, "Every
enum is structured like `Option` and `Result`", #110): `value`, `error` and
`blockedBy` become `succeeded`, `failed` and `blocked`, with no aliases
(pre-1.0). They are methods on the main `JobEnd`, so they never meet the
root's `succeeded` and `failed` guards, and the mini functions live in
`@sekhmet/job/end/mini`, apart from them.

