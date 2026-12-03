---
type: feat
packages:
  - "@sekhmet/issue"
---

isIssue(value) says whether a value is an issue, recognized by its shape rather than instanceof, so an issue built by another copy of the package counts too: a struct under primordials' shared struct key whose params hold a string code and message, a value, and a hint and docs that are strings when present. An enum's, vow's or effect's struct is not one, and a value whose reads throw (a hostile Proxy) is not one either; it never throws. It is exported from @sekhmet/issue/issue/mini, its new path @sekhmet/issue/issue/mini/predicates, and @sekhmet/issue/issue, where it narrows to the mini Issue. render now follows a cause with that shape, so a cause from another copy renders too, and a cause whose reads throw ends the chain instead of throwing (#164)
