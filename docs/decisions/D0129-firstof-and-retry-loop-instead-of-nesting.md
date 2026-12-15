---
id: D129
title: '`firstOf` and `retry` loop instead of nesting'
status: accepted
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#16"]
---

# D129: `firstOf` and `retry` loop instead of nesting

_Moved by [26](D0139-recovery-moves-to-sekhmet-breaker-owner-2026-12-03.md) (2026-12-03, #164): it now governs `@sekhmet/breaker/recovery`; what it says of attempts and issues is superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md)._

Built as nested `orElse`/`andThen` vows, `retry(…, { times: 1000 })` and a
`firstOf` list of about 10k overflowed the stack, since each sync run nested
another vow (found in review, 2026-11-20). Both now run through one loop:
it carries on while each run's vow is already resolved, and subscribes only
to a pending one, resuming the loop when it settles. A sync run still
settles at once, and neither a long sync nor a long async run nests the
stack.

