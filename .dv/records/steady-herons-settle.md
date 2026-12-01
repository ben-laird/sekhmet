---
type: fix!
packages:
  - "@sekhmet/vow"
---

Ask for @sekhmet/enum ^0.13.1, which is incompatible with the ^0.12.0 asked for before, and for @sekhmet/primordials ^0.1.1, so that @sekhmet/panic 0.6.0 and what it depends on share one copy of it even under a lockfile that holds 0.1.0. Update your @sekhmet packages together: primordials 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)
