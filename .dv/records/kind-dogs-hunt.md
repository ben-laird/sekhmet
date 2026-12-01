---
type: feat!
packages:
  - "@sekhmet/dispatch"
  - "@sekhmet/schema"
  - "@sekhmet/issue"
---

A throw of anything but a Panic in user code run under panics reaches the hook, and a Panicked, as a Panic (Foreign) whose cause is the thrown value: a listener's (dispatch), a parser's, mapping's or rejection's (schema, also what toStandard's validate throws), and a dependent's of a recovery (issue). A foreign throw unwrapped out of one boundary inside a fromPromise repair now settles Panicked, not Err. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)
