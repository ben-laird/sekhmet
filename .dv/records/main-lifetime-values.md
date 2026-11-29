---
type: feat!
packages:
  - "@sekhmet/lifetime"
---

Lifetime now hands out main values, so they chain: Lifetime's value and with return a main Option (from @sekhmet/enum/option), Resource's start returns a main Vow (from @sekhmet/vow) of a main Outcome (from @sekhmet/panic/outcome), as in resource.start({ input, panics }).poll().expectReady("sync").unwrap(), and the ending and ended signals poll main Polls through @sekhmet/dispatch. A main value subclasses the mini one, so it still passes wherever a mini Option, Vow or Outcome is expected. Code that compares these values with mini Some, None, Ok, Panicked or Ready (assertEquals checks the class) must use the main constructors instead (#109)
