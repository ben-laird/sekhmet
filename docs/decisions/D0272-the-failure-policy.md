---
id: D272
title: The failure policy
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
aliases: ["seshat#6"]
---

# D272: The failure policy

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
  [decision 13](D0279-info-accessors-replace-the-guards-346.md): the guards are
  now info accessors.)_

