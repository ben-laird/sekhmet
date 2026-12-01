---
type: fix!
packages:
  - "@sekhmet/effect"
  - "@sekhmet/job"
  - "@sekhmet/workflow"
---

Ask for @sekhmet/panic ^0.6.0, which is incompatible with the panic asked for before, and panic with its Panic, so a boundary of that release hands on what this package throws instead of wrapping it as a foreign throw. An older panic's instanceof Panic does not match it. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so a read across them fails with "Cannot read properties of undefined (reading 'variant')" (#164)
