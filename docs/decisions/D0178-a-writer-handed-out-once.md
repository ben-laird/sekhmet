---
id: D178
title: A writer handed out once
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: [D176]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#11"]
---

# D178: A writer handed out once

A `Machine<M>` can only be read: `state()`, `isBusy()` and `isTerminal()`
are its whole surface. Sending goes through a `Writer<M>`
(`{ send, sendFrom }`, function-typed properties), which the machine hands
out once, when it is made:

- `new Machine<M>({ initial, table, panics, withWriter })` calls
  `withWriter(writer)` from its constructor, as `new Vow(executor)` hands
  its executor the resolver;
- `machineWithWriter<M>({ initial, table, panics })` returns
  `{ machine, writer }`, as `vowWithResolver` returns `{ vow, resolve }`.

The snapshot, queue and table live in an internal engine, shared by the
machine and its writer and exported by neither. The writer is invariant;
the machine became covariant in decision 12.

- **Closed:** no view of a machine can write to it, however it is typed. A
  method-syntax view `{ send(event: unknown): unknown }` of a machine is a
  type error ("Property 'send' is missing"), pinned in `src/types.test.ts`
  ("no view of a machine can write to it").
- **Closed:** a function-typed view of a writer with a wider event type is
  rejected, since its members are checked contravariantly.
- **Accepted** (owner, 2026-11-21): a method-syntax view of the _writer_
  (`{ send(event: unknown): unknown } = writer`) compiles, because
  TypeScript compares bivariantly when the target is a method. That is
  TypeScript's deliberate trade-off, the one `WritableStream`'s `write`,
  `Map.set` and arrays live with, and the carrier `vowWithResolver` returns
  has the same view (`{ resolve(value: unknown): void }`). Both are pinned
  in one test, named for the accepted trade-off.
- **Considered and ruled out** (owner, 2026-11-21): a nominal writer (an
  unexported `unique symbol` key) or free functions in place of a writer
  object would close that view too, but at too high a cost: every send
  would go through a symbol or a bare function, with no precedent in the
  repo, to guard against a view TypeScript lets through for every writable
  type ([#98](https://github.com/ben-laird/sekhmet/issues/98)'s third hole).
- **Note:** with no writing members, `Machine` could soundly be covariant
  (`out M`, like Rust's `&T`); it stays `in out` as the owner specified.
  _Superseded by decision 12._

