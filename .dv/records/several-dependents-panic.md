---
type: feat!
packages:
  - "@sekhmet/vow"
---

When two or more dependents throw in one resolve, it now throws a Panic (from @sekhmet/primordials/panic, re-exported by @sekhmet/panic) named Panic (vow/DependentsThrew), not a plain AggregateError. Its cause is an @sekhmet/issue issue with the code vow/DependentsThrew, the message "Several dependents threw while a vow resolved." and the value DependentsThrewInfo ({ thrown }, a new exported type): every throw, unchanged, in the order the dependents ran; the panic's message counts them ("2 dependents threw while a vow resolved."). Read readIssue(error.cause)?.value().thrown (from @sekhmet/issue/issue) where you read error.errors. A single throw is still rethrown unchanged, and derived vows still nest one level's throws inside the next level's panic. A panic boundary now reports that panic as itself instead of wrapping an AggregateError as Panic (Foreign); report-once still never looks inside it. The package now depends on @sekhmet/issue (#164)
