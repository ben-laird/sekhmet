---
type: feat!
packages:
  - "@sekhmet/enum"
---

Latch is immutable: the activate and deactivate functions move to LatchSlot, a new invariant type that holds a Latch (@sekhmet/enum/latch-slot); build one with latchSlot(initial) and read it with state(). What returned the latch it switched now returns the slot, the Replace forms return the Latch the slot held, and @sekhmet/enum/latch/mini/mutation is gone
