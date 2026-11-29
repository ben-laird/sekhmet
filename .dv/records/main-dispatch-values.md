---
type: feat!
packages:
  - "@sekhmet/dispatch"
---

Dispatch now hands out main values, so they chain: DispatchController's dispatch returns a main Option (from @sekhmet/enum/option), every DispatchSignal's poll returns a main Poll (from @sekhmet/enum/poll), and toVow returns a main Vow (from @sekhmet/vow), as in controller.dispatch(value).isNone() or signal.poll().expectReady("dispatched"). A main value subclasses the mini one, so it still passes wherever a mini Option, Poll or Vow is expected. Code that compares these values with mini Some, None, Ready or Pending (assertEquals checks the class) must use the main constructors instead (#109)
