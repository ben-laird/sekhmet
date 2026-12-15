---
id: D130
title: Issue predicates are booleans; narrow the state snapshot
status: superseded
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D138]
amends: []
amended_by: []
tags: []
aliases: ["issue#17"]
---

# D130: Issue predicates are booleans; narrow the state snapshot

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

2026-11-20. `isUnhandled`, `isHandled` and their `…And` forms on an `Issue`
return a plain `boolean`, not a type guard. Handling replaces the issue's
state in place, and TypeScript keeps a narrowing on a `const` across
`await`s and calls, so a guard on the issue would go stale once an attempt
switched it in between. Invariance in `R` also rules out a guard such as
`self is Issue<T, never>`.

A state read with `state()` is an immutable snapshot (handling assigns a new
`IssueState`, never mutates one), so narrowing it is sound. `IssueState` and
`IssueStateVariants` moved to their own main/mini feature, `state`
(`@sekhmet/issue/state`), whose `isUnhandled` and `isHandled` are type
guards in the shape of `isSome`/`isOk` and Attempt's predicates
(`self is Enum<Isolate<IssueStateVariants<T, R>, "Unhandled">> &
IssueState<T, R>`). They narrow the variant only: the type parameters stay,
since a state is invariant. Its `isUnhandledAnd` and `isHandledAnd` are
guards of the same type: they narrow the variant, and take a plain boolean
predicate, since a type-guard predicate couldn't narrow an invariant
parameter (owner's choice, 2026-11-21; the first cut returned a plain
`boolean`). A separate feature keeps the names, which clash with Issue's
predicates. The main `Issue.state()` returns the main `IssueState`, so
`notFound.state().isUnhandled()` narrows. Pre-1.0, the move is clean: the
`issue` feature no longer exports `IssueState`.

Refined 2026-11-21 (the owner's call, #104): a guard's false branch
removes the guarded type, so an `…And` guard collapsed an already-narrowed
state to `never` when its predicate failed, though it was still a live
`Unhandled` state. IssueState's and Attempt's `…And` forms are now
overloaded: on a value already narrowed to their variant they return a
plain `boolean`, keeping it in both branches; on any other value they
narrow as before. gen-main learned to take such a narrowed receiver as a
method's `this` parameter and to keep overloaded guards. `@sekhmet/enum`'s
`…And` forms have the same hole, tracked in #104.

