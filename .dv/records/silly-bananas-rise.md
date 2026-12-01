---
type: feat!
packages:
  - "@sekhmet/panic"
---

catchUnwind wraps a foreign throw (a throw or rejection of anything but a Panic) in a Panic (Foreign) whose cause is the thrown value: the hook reports the wrapper, Panicked holds it, and unwrap and resumeUnwind throw it, so a thrown primitive is reported once however many boundaries it crosses. Read the original from .cause (payload instanceof Panic && payload.cause instanceof SyntaxError). A runtime reuses a thrown object's wrapper wherever it catches that object raw, so it is still reported once (a primitive thrown again is a new panic); resumeUnwind of a raw value throws its wrapper; PanicHookFailure.payload is the wrapper; and a hook's stack is always set, the thrown error's own frames where it has any. asPanic({ thrown, name }) wraps a value by hand under a name of your own. The default hook hands any Panic's object cause that has no stack to the console, typed causes included, and no longer throws on an object the console cannot print. Update your @sekhmet packages together: under a lockfile that holds @sekhmet/primordials 0.1.0, updating only some loads a second copy of it, and 0.1.0 and a newer copy can't read each other's structs, so the main catchUnwind fails with "Cannot read properties of undefined (reading 'variant')" (#164)
