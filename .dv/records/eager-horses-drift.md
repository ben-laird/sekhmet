---
type: feat!
packages:
  - "@sekhmet/enum"
---

Option is immutable: insert, getOrInsert, getOrInsertWith, replace, take and takeIf move to OptionSlot, a new invariant type that holds an Option (@sekhmet/enum/option-slot); build one with optionSlot(initial) and read it with state(). A snapshot state() hands out never changes, and @sekhmet/enum/option/mini/mutation is gone
