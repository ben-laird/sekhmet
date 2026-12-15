---
id: D304
title: 'An issue''s message is the header; the panic''s carries the values (owner, 2026-12-03, #164)'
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
aliases: ["workflow#6"]
---

# D304: An issue's message is the header; the panic's carries the values (owner, 2026-12-03, #164)

Per #164's "Conventions found in review": an issue's message is stable,
neutral wording with no runtime values, and the panic's message is the
caller's or the context's text. Each workflow issue's message is its helper's
fixed header (`a code path that is not implemented yet was executed`,
`a code path that is deliberately not implemented was executed`,
`an unreachable code path was executed` or `an invariant was violated`), a
constant in the source; nothing a caller passes, not the description, the
expected behavior, a rendered value or a URL, reaches it. Those go into the
panic's message, after the header, and into the issue's value.

- **Why:** a code and a message that never vary let a report, a log search or
  a dashboard group every occurrence of one problem; the values that differ
  per occurrence are in the value, as data, and in the panic's message.
- **The repeated header:** the panic's message opens with the same line as
  the issue's message. Panic's default hook skips that repeated line when it
  renders the cause, so workflow changes nothing for it.

