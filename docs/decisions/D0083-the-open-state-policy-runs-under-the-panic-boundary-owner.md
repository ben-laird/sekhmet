---
id: D83
title: 'The open-state policy runs under the panic boundary (owner decided, 2026-11-29)'
status: accepted
date: 2026-11-29
decision-makers: []
scope: breaker
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["breaker#17"]
---

# D83: The open-state policy runs under the panic boundary (owner decided, 2026-11-29)

A guard answers a turnaway by calling `whenOpen`. It used to call it bare:
when the call was turned away at once, a throw came straight out of the
guarded call's `run`; when it was turned away later, from inside the
machine's queue (a call made re-entrantly, from a rule), the throw landed
in the machine's drain, unreported and not a `Panicked`, and escaped
whichever send drove the drain, against the panic rules ("catch where no
caller is waiting").

- **The guard runs `whenOpen` under the breaker's `panics`**
  (`catchUnwind`, flattened with `fromCaught`; since #311 the boundary's
  `Outcome<Result<R, …>>` is the guard's, with no flattening): a throw is
  reported once
  and the guarded call settles `Panicked` with it, whether the turnaway
  came at once or later. A policy that answers is unchanged: `FailedOpen`
  settles `Ok(residue)`, `FailedClosed` settles `Err(Blocked(details))`
  (decision 2).
- **A double fault settles the call and escapes once** (owner decided,
  2026-11-29, following machine's 609b0f8). If the hook throws while
  reporting the policy's panic, the guarded call still settles `Panicked`
  with the policy's own payload (the guard settles its own vow first), and
  the `Panic (panic/HookFailure)` then escapes, never reported again:
  - **turned away at once:** out of the guarded call's `run`, so the caller
    gets the throw;
  - **turned away later**, from inside the machine's queue: out of
    whichever send drained the queue, once the queue has drained. The
    machine's settle boundary passes a dependent's `Panic (panic/HookFailure)`
    through unreported (machine decision 18), so the hook never sees its
    own failure, and nothing is left stranded or busy.

  A report's double fault (decision 16) escapes the same way for a
  synchronous recovery; for an asynchronous one it is thrown where the
  recovery's vow settles, outside any caller, where it becomes an unhandled
  rejection, and the guarded call may never settle.
- **Documented** in `OpenPolicy`'s and `GuardOptions["whenOpen"]`'s TSDoc.
- **Pinned** in `src/breaker.test.ts` ("a whenOpen that throws settles the
  turned-away call Panicked", "a whenOpen that throws for a call turned
  away later settles it Panicked"), both on the synchronous path; both fail
  without the boundary. The double faults in "a whenOpen double fault
  settles the call with the policy's panic and escapes" and "a queued
  whenOpen double fault settles that call, escapes once, and strands
  nothing", the queued one failing without the fix.

