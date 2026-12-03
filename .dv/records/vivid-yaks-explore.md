---
type: feat
packages:
  - "@sekhmet/issue"
---

raiseToPanic(issue, { message? }) makes an issue a panic: it throws a Panic whose name is the issue's code (it reads Panic (<code>), or just Panic for an empty code), whose message is the issue's unless options.message gives one, and whose cause is the issue itself. It reads the issue once and always throws a Panic: an issue it cannot read gives an unnamed Panic, with the caller's message or one saying so, caused by the value, and a caller's message it cannot read counts as absent. It is exported from @sekhmet/issue/issue/mini and its new path @sekhmet/issue/issue/mini/raise, with its RaiseToPanicOptions type, and is the method issue.raiseToPanic({ message? }) on main Issue (#164)
