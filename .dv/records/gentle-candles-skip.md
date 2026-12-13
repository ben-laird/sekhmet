---
type: feat!
packages:
  - "@sekhmet/job"
---

Spell Cancelled with one l, in American English (Sekhmet now writes American English throughout). JobEnd's Cancelled variant is Canceled (constructor Canceled(), kind "Canceled", isCanceled). JobEvent's is Canceled too, with its payload type CancelledEvent renamed CanceledEvent, its accessor canceled(), and isCanceled, isCanceledAnd, expectCanceled, unwrapCanceled, unwrapCanceledOr and unwrapCanceledOrElse, as functions and methods. The runIf condition cancelled() is canceled() (its dry-run description reads "canceled()"), and the cancelled field of ConditionInput, ShouldRunInput and RunIfInput is canceled. No aliases: rename each one. (#351)
