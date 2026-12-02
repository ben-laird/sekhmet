---
type: fix
packages:
  - "@sekhmet/dispatch"
---

Building a DispatchSignal outside the package, which the types already refuse, throws a Panic (IllegalConstructor) with the same message, where it was a TypeError; new DispatchSignal() with no argument panics the same way. Code that checks instanceof TypeError for it checks instanceof Panic instead (#164)
