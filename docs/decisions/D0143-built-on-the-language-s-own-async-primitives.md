---
id: D143
title: Built on the language's own async primitives
status: accepted
date: 2026-11-18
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
aliases: ["job#2"]
---

# D143: Built on the language's own async primitives

- A job body is any `async` function. Cancellation is an `AbortSignal`, so it
  reaches `fetch`, Deno and Node APIs, and libraries.
- Cancellation is cooperative: a promise can't be canceled, so a body has to
  observe its signal.
- Job doesn't depend on `@sekhmet/effect`. An optional bridge,
  `@sekhmet/job/effect`, can accept an effect as a body later, the same way
  `@sekhmet/property/schema` does. It isn't built.

