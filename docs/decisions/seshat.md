# Seshat design

> The decision record for `@sekhmet/seshat`, kept as project history. The
> user docs are the package's [README](../../packages/seshat/README.md) and
> its [`docs/`](../../packages/seshat/docs/) pages. The package is an
> unpublished prototype (`"publish": false`) while
> [#345](https://github.com/ben-laird/sekhmet/issues/345) settles it.

The design proposal (2026-12-12) weighed the participant protocol, nesting,
how a transaction is found, panics at the boundary, isolation and how each
named participant joins. The owner decided its open questions the same day.
Decisions are numbered in the order they were made; a later one that
replaces an earlier one marks it _superseded_ and links its successor.

## 1. Layered semantics, a synchronous core first

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

- **An atomic, in-memory core with rollback.** Writes are tentative until
  the outermost transaction commits; if the body returns `Err` or panics,
  every participant is restored and nobody hears anything.
- **Nested transactions are savepoints the framework flattens.**
  Participants never see levels (decision 4).
- **Batching is the degenerate case:** a transaction with nothing to undo,
  whose commit hooks are the batch's one flush.
- **Async sagas are a later layer,** a second function
  (`transactAsync({ context, panics, run })`, returning a
  `Vow<Outcome<Result<T, E>>>`), since it returns a different type. Not
  built; v1 sagas will require a hand-written `compensate` (owner,
  2026-12-12, OQ-7).

## 2. The participant protocol: an undo log plus commit hooks

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

A participant registers with the innermost open transaction:

- `tx.onRollback(undo)`: one undo-log entry, an inverse operation or the
  restore of a snapshot.
- `tx.onCommit(publish)`: a deferred notification (a flush, a held send).
- `tx.enlist({ key, participant })`: a keyed `Participant`
  (`{ rollback, commit? }`) whose factory runs once per key per savepoint
  level, so a thousand writes to one resource take one snapshot.

The guarantees, each pinned by a test:

- **Undo-log entries** run at most once, in reverse registration order, only
  if their transaction (or one that encloses it) rolls back, and all of them
  run even if one throws (decision 6).
- **Commit hooks** run at most once, in registration order, only after the
  outermost transaction commits and the stack has been popped, so a write in
  a hook is outside any transaction.
- **No entry gets both.** A rollback drops the hooks; a commit drops the log.
- **Registrations go to the innermost transaction only.** An outer handle
  used while a savepoint is open panics (`seshat/NotInnermost`), and so
  does a settled one (`seshat/TransactionSettled`).

Undo logs cost O(writes); a snapshot is one undo entry, so both styles mix.
**Rejected:** snapshot-only (O(size) for collections, and it can't express
an inverse operation such as closing a subscription a tentative recompute
opened); two-phase prepare/commit/abort (voting is for distributed or
durable resources; in memory a check belongs in the body, returning `Err`).
**No `onPrepare` in v1** (owner, 2026-12-12, OQ-1).

## 3. A context value holds the stack; `transact` returns a `Result`

_Decided by the owner on 2026-12-12 (#345, OQ-2). Implemented 2026-12-12._

- **No module-level state.** `transactionContext()` makes a
  `TransactionContext`, a value shared by the participants that should
  commit and roll back together, as atum's realm holds its tracking stack.
  `current(context)` finds the innermost open transaction as a main
  `Option<Transaction>`; the body is handed it as `tx`. seshat's source is
  in the readiness module-state check's stateless roots.
- **`transact({ context, run })` returns a main `Result<T, E>`:** `Ok`
  commits, `Err` rolls back and is returned. `run` takes the mini `Result`
  as its return type, so a body may return either form.
- **A panic rolls back and is rethrown untouched.** seshat takes no panic
  boundary: its body runs inside its caller's own call, so the panic
  propagates (`.claude/skills/patterns/reference.md`, "Panics", rule 1). Catching, undoing
  and rethrowing the same payload still propagates, and seshat reports
  nothing. Only the saga layer, which runs off the caller's stack, will take
  `panics`.
- **A thenable from `run` rolls back and panics with `seshat/AsyncBody`:**
  writes after an `await` would land outside the transaction. The type
  already refuses an async body; the check catches untyped callers.

**Rejected:** passing `tx` to every write (`s.set(v, { tx })`), which reaches
into every API; returning `Outcome<Result<T, E>>` from the sync core, a catch
with no waiting caller.

## 4. Nesting: savepoints, the parent's keyed participant wins

_Decided by the owner on 2026-12-12 (#345, OQ-8). Implemented 2026-12-12._

A nested `transact` on the same context is a savepoint with its own log.

- **Inner abort:** its log runs in reverse and its hooks are dropped; the
  body around it gets the `Err` and may carry on.
- **Inner commit:** its log and hooks append to the parent's, still in
  registration order, since only the innermost accepts registrations. For a
  keyed participant, the parent's wins if it has the key (its snapshot is
  older): the inner one's rollback and commit are both dropped. Otherwise
  the inner one moves up with its key, so a later `enlist` of that key in
  the parent does nothing. Unkeyed hooks append.
- **Outer abort:** undoes everything, committed savepoints included.

**Rejected:** a savepoint-aware protocol (`begin`/`release`/`rollbackTo` per
level, SQL-style): every participant would track levels for no gain.

## 5. Dependencies and adapters

_Decided by the owner on 2026-12-12 (#345, OQ-3). Phase 6, the atum client,
implemented 2026-12-13 in atum; phases 4, 5, 7 and 8 not built._

seshat depends only on `@sekhmet/primordials`, `@sekhmet/enum`,
`@sekhmet/issue` and `@sekhmet/panic` (and `@sekhmet/vow` later, for sagas).
Adapters for packages below it (the enum slots, phase 4) live in seshat;
packages above it host their own (atum's realm, nun's `held` sender,
machine's engine hook), so seshat never imports an unpublished prototype.
An atum realm with no context makes a private one (OQ-10). The order: slot
adapters, nun `held`, the atum client, machine, then sagas in their own
issue.

The atum client came first, in atum's `src/transaction.ts` (atum decisions
P17 to P23). The two gaps it found in seshat's API are filled by
[decision 14](#14-settle-hooks-and-isrollingback).

## 6. The failure policy

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

Every panic is raised from an `@sekhmet/issue` issue with `raiseToPanic`
(or made with `toPanic`, for `seshat/AsyncBody`, which the rollback carries
as its reason before it is thrown), named after its code:

| Panic                                | When                                                               | Issue value                                    |
| ------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------- |
| `Panic (seshat/RollbackFailed)`      | One or more undo-log entries threw; every entry still ran          | `RollbackFailedInfo`, `{ reason, failures }`   |
| `Panic (seshat/CommitHooksThrew)`    | Two or more commit hooks threw; the state stays committed          | `CommitHooksThrewInfo`, `{ thrown }`           |
| `Panic (seshat/SettleHooksThrew)`    | Settle hooks threw: two or more, or any while already throwing     | `SettleHooksThrewInfo`, `{ thrown, replaced }` |
| `Panic (seshat/AsyncBody)`           | The body returned a thenable                                       | `undefined`                                    |
| `Panic (seshat/NotAResult)`          | The body returned anything else that isn't a `Result`              | `{ returned, cause }`                          |
| `Panic (seshat/TransactionSettled)`  | A handle was used after its transaction settled                    | `{ operation, depth }`                         |
| `Panic (seshat/NotInnermost)`        | An outer handle was used while a savepoint inside it was open      | `{ operation, depth, innermost }`              |
| `Panic (seshat/WriteDuringRollback)` | A registration or a `transact` on the context while a rollback ran | `{ operation, depth }`                         |

- **A failed rollback is always a `RollbackFailed`,** even with one failure,
  and even when the body itself threw: the panic replaces the body's payload,
  which its `reason` keeps. `failures` are in the order the entries ran
  (newest first). _Confirmed by the owner, 2026-12-12._
- **A single throwing commit hook is rethrown unchanged,** so a boundary
  still recognizes a payload it already reported; several become one
  `CommitHooksThrew`, as `vow/DependentsThrew` does. Either way the rest of
  the hooks ran first, and `transact`'s `Ok` is lost to the throw.
- **`isRollbackFailedPanic` and `isCommitHooksThrewPanic`** recognize the two
  by their issue (`instanceof Panic`, then the cause read once with
  `readIssue`, its code and its fields), narrowing to a `Panic` of a mini
  `Issue` of the exported info. The misuse infos are internal. _Confirmed
  by the owner, 2026-12-12._ _(Superseded by
  [decision 13](#13-info-accessors-replace-the-guards-346): the guards are
  now info accessors.)_

## 7. The rollback reason is an enum

_Implemented 2026-12-12; confirmed by the owner on 2026-12-12 (#345)._

`RollbackFailedInfo.reason` says why the failed rollback ran:
`RollbackReason` is `Aborted(err)` (the body returned `Err`) or
`Panicked(payload)` (it threw; an async body's payload is its
`seshat/AsyncBody` panic). It is structured like `Option`, with a generated
main (`@sekhmet/seshat/rollback-reason`); `Panicked` follows the repo's rule
for an enum's own panic terminal (an `unknown` payload). Both payloads are
`unknown`, since a caught panic's info isn't typed at the catch site. The
root exports the class but not the constructors, so `Panicked` doesn't read
as `Outcome`'s beside `@sekhmet/panic/outcome`.

## 8. ~~`seshat/ForeignContext` is a context this copy didn't make~~

_Superseded by [decision 10](#10-seshatforeigncontext-is-reserved-not-raised-by-the-core)._

_Implemented 2026-12-12; removed 2026-12-12._

The design names the code without saying when it fires, and the core has no
call that takes both a context and a transaction. As first built,
`transact` and `current` panicked with it when the value passed as a
context wasn't an `instanceof TransactionContext` from this copy of seshat:
a forgery only untyped code can pass, or a context from another copy.

## 9. Small choices

_Implemented 2026-12-12; confirmed by the owner on 2026-12-12 (#345)._

- **`tx.depth()` counts from `0`:** the outermost is depth `0`, a savepoint
  inside it `1`. A settled handle still answers `depth()`.
- **A participant factory that throws** propagates through `enlist` into the
  body, so the body throws and the transaction rolls back; the key isn't
  recorded. The key is recorded before the factory runs (and given back if
  it throws), so a factory that enlists its own key again does nothing
  rather than registering a second rollback (found by review,
  2026-12-12).
- **The context is a `Struct` of closures** (`TransactionContextParams`:
  `transact`, `current` and `rollingBack`), so its stack lives in no field
  anyone can read.
- **Its cross-package types need no allowlist.** The API names enum's
  `Result`, `Option` and `Enum` types, primordials' `Struct` and issue's
  `Issue`, which seshat doesn't re-export. The owner accepted an allowlist
  for them (2026-12-12), but none was ever added: doc lint runs once over
  every package's export set, so a type a sibling package exports counts
  as exported, as it does on JSR.

## 10. `seshat/ForeignContext` is reserved, not raised by the core

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

The core no longer checks that a context is an `instanceof
TransactionContext`. A context is a `Struct` of closures, so one made by
another copy of seshat works as it is: `transact` and `current` call its own
closures. The code `seshat/ForeignContext` is reserved for a future adapter
that takes both a context and a transaction, where the two can disagree;
the core never raises it.

## 11. A body that returns no `Result` still settles its transaction

_Found by review on 2026-12-12 (#345). Implemented 2026-12-12._

A body that returned something other than a `Result` (only untyped code
can: `undefined`, a number, an object whose `then` getter throws) made
`Result.fromMini` or the thenable check throw after the transaction was
popped, with no rollback and no hand-up, so a savepoint's undo entries were
lost for good. Now everything that reads the return runs inside one guard:
a thenable is refused with `seshat/AsyncBody`, and anything that fails to
read as a `Result` with `seshat/NotAResult` (its value holds what was
returned and what reading it threw). Either way the transaction rolls back
first, carrying the panic as its `Panicked` reason, then throws it. A
refused thenable is left alone: if it rejects later, the rejection is the
caller's.

## 12. A rollback runs on the stack, and accepts no writes

_Owner-confirmed on 2026-12-12 (#345, option (b) of review). Implemented
2026-12-12._

A rollback used to run after its transaction was popped, so an undo entry
that called `current(context)` found the parent (or nothing) and could
register with it: a savepoint's restore would land in the outer undo log,
or an outermost one would write outside any transaction and notify at once.
Now a rollback runs while its transaction is still on the stack, marked as
rolling back, and it is popped once every entry has run, even when entries
threw. During that time `current(context)` returns the rolling-back
transaction, and any registration on the context (`onRollback`,
`onCommit`, `enlist`, through `current` or a kept handle) or a nested
`transact` on it panics with `seshat/WriteDuringRollback`, whose value is
`{ operation, depth }` (`depth` is the transaction rolling back). An undo
entry restores directly and never registers. The panic is thrown inside the
entry, so it is collected with the other failures and surfaces in the
`seshat/RollbackFailed` panic. Commit hooks are unchanged: they run after
the stack is empty.

The options were (a) keep popping first and document it, (b) this, and (c)
let entries register with the parent. (b) makes a misplaced restore a loud
bug instead of a silent write to the wrong log.

## 13. Info accessors replace the guards (#346)

_Decided by the owner on 2026-12-13 for every package
([#346](https://github.com/ben-laird/sekhmet/issues/346)). Implemented the
same day._

`isRollbackFailedPanic` and `isCommitHooksThrewPanic` are replaced by
`rollbackFailedInfo(thrown: unknown): Option<RollbackFailedInfo>` and
`commitHooksThrewInfo(thrown: unknown): Option<CommitHooksThrewInfo>`, with
the main `Option` from `@sekhmet/enum/option`, since the transaction feature
has no main/mini split. Each recognizes its panic exactly as its guard did
and returns `Some` of the issue's value, or `None`, and never throws. The
guards are removed, with no alias. The rule and its reasons are panic's
decision 9 (#346, `docs/decisions/panic.md`):
a guard narrowed to a mini `Issue`,
so a main caller had to write `Issue.fromMini(p.cause).value()` to reach the
info.

## 14. Settle hooks and `isRollingBack`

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
