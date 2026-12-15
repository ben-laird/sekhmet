---
id: D177
title: Owner answers (2026-11-21)
status: accepted
date: 2026-11-21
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
aliases: ["machine#10"]
---

# D177: Owner answers (2026-11-21)

The owner answered the prototype's open questions:

1. **Sends stay `Vow`-only.** There is no `sendNow` and no sync mode; a
   synchronous client reads a settled vow with `value()`.
2. **The method-view hole: a separate writer, handed out once**, following
   `Vow`'s resolver. See decision 11.
3. **The bundled `Machine<Spec<…>>` stays** for now (decision 1).
4. **A panic settles the send as `Panicked`** (decision 8): a vow that never
   settles is no answer, not an error state. The panic is reported to the
   runtime's hook **exactly once**, by the boundary the handler runs under
   (`catchUnwind` for a throw, `catchUnwindAsync` for a rejection; one
   `catchUnwind` for both since decision 18); the
   machine never reports it again, and re-raising the `Panicked` payload
   through the same runtime is not reported again either, since a runtime
   reports each payload once (pinned in `src/machine.test.ts`).
5. **Queue bounds and cancellation are deferred** (decision 3).
6. **The breaker keeps `trial` as its own event.**
7. **Publishing stays off** (`"publish": false`) until the package
   graduates.

