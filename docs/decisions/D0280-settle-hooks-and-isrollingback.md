---
id: D280
title: Settle hooks and `isRollingBack`
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#14"]
---

# D280: Settle hooks and `isRollingBack`

_Decided by the owner on 2026-12-13 (#345): seshat gains both. Implemented
2026-12-13; the exact semantics below were the implementer's, confirmed by
the owner the same day._

Building the atum client found two gaps: a participant couldn't ask whether
a rollback was under way short of registering and catching the panic, and
nothing ran once the outermost transaction settled either way, so cleanup
that no rollback can undo (an effect disposed inside a savepoint that rolls
back) had nowhere to go.

- **`tx.onSettle(settle: () => void)`.** A hook that runs at most once,
  after the outermost transaction settles, committed or rolled back, once
  the stack is empty: after the commit hooks on a commit, after the undo log
  (and the pop) on a rollback, in registration order. It receives nothing:
  cleanup that differs by outcome belongs in `onCommit` or `onRollback`.
  The alternative, a settlement value (`Committed` or `RolledBack`), would
  need a new enum for a need no participant has shown.
- **A savepoint hands its settle hooks to its parent whether it commits or
  rolls back,** so no level drops them; only the outermost runs them.
- **It is the one registration allowed while a transaction rolls back.**
  It writes nothing tentative and publishes nothing, so decision 12's
  reason doesn't apply, and it is how an undo entry defers cleanup it can't
  do yet. It still requires the innermost, unsettled handle
  (`seshat/NotInnermost`, `seshat/TransactionSettled`).
- **Failures.** Every hook runs even if one throws. With nothing else
  thrown, one throw is rethrown unchanged and several become one
  `seshat/SettleHooksThrew` (as commit hooks do). If `transact` was already
  throwing (the body's panic, a failed rollback, a commit hook's throw),
  any settle hook's throw becomes a `seshat/SettleHooksThrew` whose
  `replaced` holds `Some` of the throw it replaced, as a failed rollback
  keeps its reason; nothing is lost. `SettleHooksThrewInfo` is
  `{ thrown, replaced: Option<unknown> }`, read by
  `settleHooksThrewInfo(thrown: unknown): Option<SettleHooksThrewInfo>`, an
  info accessor like decision 13's. The alternatives were to let the earlier throw
  win and drop the hooks' throws, or to keep the earlier throw and lose
  them.
- **`isRollingBack(context): boolean`** is `true` exactly while an undo log
  on the context runs. A participant whose own undo entries reach code that
  would register asks it and acts directly instead.
