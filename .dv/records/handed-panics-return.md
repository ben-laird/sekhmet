---
type: feat
packages:
  - "@sekhmet/issue"
---

Add `toPanic(issue, { message? })` (mini, from `@sekhmet/issue/issue/mini` and `@sekhmet/issue/issue/mini/raise`) and `issue.toPanic({ message? })` (main): the `Panic` that `raiseToPanic` throws, returned instead of thrown, for a panic that is handed on (rejected, settled as a payload, or collected). It is named after the issue's code, worded with the caller's message or the issue's, and caused by the issue, from one read of each, and never throws; `raiseToPanic` now throws what it returns. (#164)
