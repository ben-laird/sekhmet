---
type: fix
packages:
  - "@sekhmet/primordials"
---

Copies of this package share Struct's key, Symbol.for("@sekhmet/struct@1"), so two copies loaded together read each other's structs (enums, vows, effects) instead of crashing with "Cannot read properties of undefined". The number is the layout's version. 0.1.0 has a key of its own, so it still can't read a newer copy's structs; instanceof and types stay each copy's own. Update your @sekhmet packages together, so that no lockfile keeps 0.1.0 beside this version: a read across the two fails with "Cannot read properties of undefined" (#164)
