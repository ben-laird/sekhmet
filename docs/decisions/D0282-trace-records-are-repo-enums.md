---
id: D282
title: Trace records are repo enums
status: accepted
date: 2026-12-14
decision-makers: []
scope: thoth
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["thoth T2"]
---

# D282: Trace records are repo enums

_Decided by the owner on 2026-12-13 (#356, design question 1)._ The
design recommended plain `{ kind, … }` objects, as an exception to
the patterns skill's enum rule. The owner chose enums: each record family is an
enum structured like `Option` and `Result` (an exported `…Variants` type,
a mini class, a constructor per variant, predicates, accessors and the
unwrap set, and a main generated with `construct: "variant"`), with a
`toJSON`, so the trace stays serializable.

Where each family lives, and how the envelope composes with it, is
recorded in T6 once phase 1 builds it.

