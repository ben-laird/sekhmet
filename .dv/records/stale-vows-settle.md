---
type: fix!
packages:
  - "@sekhmet/vow"
---

isPending returns a plain boolean, in mini and main: it narrowed to the Pending variant, which went stale when the vow resolved, so a match with only a Pending arm type-checked and threw. Give the match a Resolved arm, or match poll(vow), an immutable Poll; isResolved and isResolvedAnd still narrow
