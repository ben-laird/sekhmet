---
id: D187
title: '`Rejection`''s unwraps raise enum''s issue (owner decided, 2026-12-03)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#20"]
---

# D187: `Rejection`'s unwraps raise enum's issue (owner decided, 2026-12-03)

Part of [#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4:
`Rejection`'s `expect…` and `unwrap…` call enum's `assertIsolated` with
their message, so a failed one throws `Panic (enum/UnexpectedVariant)`
with the caller's (or the default) message, and as its cause an issue whose
facts are `{ expected: [kind], actual: self, cause: payload }`. Before, the
cause was the rejection itself. There is no machine code for an unwrap, and
the machine raises no other panic of its own: a handler's throw is the
handler's, caught by the boundary (decision 8). Pinned in
`src/rejection/mini/unwrap.test.ts`.

