---
type: fix!
packages:
  - "@sekhmet/lifetime"
---

A cleanup or cause mapping that throws anything but a Panic is reported to the hook as the Panic (CleanupFailed) or Panic (CauseMappingFailed) the end report holds, not as the raw value: it is one panic, so rethrowing it under the same runtime does not report it twice. That panic (and Panic (InitFailed)) keeps the thrown error's stack, and a value that cannot be read no longer escapes as a double fault
