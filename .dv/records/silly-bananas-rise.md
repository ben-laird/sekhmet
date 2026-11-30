---
type: feat!
packages:
  - "@sekhmet/panic"
---

catchUnwind wraps a foreign throw (a throw or rejection of anything but a Panic) in a Panic (Foreign) whose cause is the thrown value: the hook reports the wrapper, Panicked holds it, and unwrap and resumeUnwind throw it, so a thrown primitive is reported once however many boundaries it crosses. Read the original from .cause (payload instanceof Panic && payload.cause instanceof SyntaxError). The same value thrown again is a new panic, reported again, objects included; resumeUnwind of a raw value throws its wrapper; PanicHookFailure.payload is the wrapper; and a hook's stack is always set, the thrown error's own frames where it has any. The default hook no longer throws on an object the console cannot print (#164)
