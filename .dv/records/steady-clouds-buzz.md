---
type: fix
packages:
  - "@sekhmet/primordials"
---

Two copies of this package recognize each other's panics: every panic carries a registered mark, Symbol.for("@sekhmet/panic@1"), and Panic's own instanceof reads it, so a directly installed copy (npm and Bun) and the one other packages use count as one. A subclass keeps the ordinary check. instanceof Panic now also refuses a Proxy of a panic and an object that only has its prototype, as boundaries already did. 0.1.1 and earlier have no mark, so update your @sekhmet packages together (#270)
