---
type: fix
packages:
  - "@sekhmet/primordials"
---

Struct's constructor defines its params with an Object.defineProperty read once as the module evaluates, instead of assigning this[struct] = params, so a setter for the struct key planted on Object.prototype after load is never called and never sees the params. The property is the same writable, enumerable, configurable own property, so getStructParams and reassigning the params work as before (#357)
