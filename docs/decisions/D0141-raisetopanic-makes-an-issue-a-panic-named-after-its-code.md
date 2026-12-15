---
id: D141
title: '`raiseToPanic` makes an issue a panic, named after its code (owner, 2026-12-03)'
status: accepted
date: 2026-12-03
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
aliases: ["issue#28"]
---

# D141: `raiseToPanic` makes an issue a panic, named after its code (owner, 2026-12-03)

`raiseToPanic(issue, { message? })` throws a `Panic` whose name is the issue's
code (it reads `Panic (config/NotFound)`, or just `Panic` for an empty
code), whose message is the issue's
unless the caller gives one, and whose cause is the issue itself. It returns
`never`. In main it is a method, `issue.raiseToPanic({ message? })`.

- **Why in issue, not primordials:** primordials sits below issue and can't
  import `Issue`, so a `panic` overload taking an issue would have to
  recognize one by shape and couldn't type it. Issue already depends on
  primordials, which holds `Panic`, so the helper adds no dependency.
- **Why the name from the code:** a report leads with the panic's name, and
  the code is the issue's permanent name, so a reader (or a log search)
  sees the same name in both.
- **Why the message can be overridden:** a panic's message can say what the
  caller expected while the issue says what went wrong; enum's `expect`
  keeps its caller's message and passes the issue as the cause.
- **The name (owner, 2026-12-03):** `raiseToPanic`, over the working name
  `panicWith`, which read as though the issue panicked with something once
  it became a method (`issue.panicWith()`). An issue is raised to a panic:
  the description becomes the throw.
- **Shape of the call:** the issue is the receiver, as in `wrap(issue,
  wording)`, so it is first, and the rest is one options object
  (the patterns skill, "Parameters: one object, except the receiver").
- **`toPanic` (owner, 2026-12-04, #164's wave-2 review):** `toPanic(issue,
  { message? })` returns the `Panic` without throwing it, exactly the one
  `raiseToPanic` throws (the same name, message and cause, from the same
  single read of the issue and the options), and `raiseToPanic` is
  `throw toPanic(…)`. In main it is a method, `issue.toPanic({ message? })`.
  It takes the same `RaiseToPanicOptions`.
  - **Why:** some panics are handed on rather than thrown: a rejection, a
    payload settled as `Panicked`, or the errors an aggregate collects. Those
    callers built the `Panic` by hand, repeating the naming rule; now one
    function holds it.
  - **Total:** it never throws, as `raiseToPanic` throws nothing but its
    panic: an issue or message it can't read words the panic as before.

