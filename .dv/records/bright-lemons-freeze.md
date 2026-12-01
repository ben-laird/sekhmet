---
type: fix
packages:
  - "@sekhmet/primordials"
  - "@sekhmet/panic"
---

The Panic class, panic and panicWithoutCause live in @sekhmet/primordials/panic, and @sekhmet/panic re-exports them, so no import changes: code below @sekhmet/panic can panic with the class its boundaries recognize, and two copies of @sekhmet/panic on one primordials share their panics instead of wrapping each other's. A Panic from a panic package before 0.6.0 is still wrapped (#164)
