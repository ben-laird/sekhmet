---
type: feat
packages:
  - "@sekhmet/issue"
---

raiseToPanic(issue, { message? }) makes an issue a panic: it throws a Panic whose name is the issue's code (it reads Panic (<code>)), whose message is the issue's unless options.message gives one, and whose cause is the issue itself. It is exported from @sekhmet/issue/issue/mini and its new path @sekhmet/issue/issue/mini/raise, with its RaiseToPanicOptions type, and is the method issue.raiseToPanic({ message? }) on main Issue (#164)
