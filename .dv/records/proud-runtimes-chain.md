---
type: feat!
packages:
  - "@sekhmet/panic"
---

The root is now panic's main: definePanicRuntime returns a runtime whose catchUnwind settles a main Vow (from @sekhmet/vow) of a main Outcome (from @sekhmet/panic/outcome), so its result chains (runtime.catchUnwind(fn).poll().expectReady("sync")). PanicRuntime and PanicBoundary at the root are the main types; a main runtime still passes wherever @sekhmet/panic/mini's PanicRuntime or PanicBoundary is expected, since main values subclass mini ones. Code that compares the root runtime's outcomes with mini Ok or Panicked values (assertEquals checks the class) must use @sekhmet/panic/outcome's, or take the runtime from @sekhmet/panic/mini, which is unchanged (#125, #109)
