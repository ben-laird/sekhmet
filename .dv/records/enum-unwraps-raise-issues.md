---
type: feat!
packages:
  - "@sekhmet/enum"
---

Unwraps and assert guards now panic with an issue as the cause. assertIsolated, assertAnyIsolated, assertEliminated and assertAllEliminated, and through them every unwrap and expect… of Option, Result, Either, FailureMode, Latch and Poll, throw a Panic (from @sekhmet/primordials/panic, re-exported by @sekhmet/panic) instead of a plain Error. The message is unchanged: the one you gave expect, or the default. The cause is no longer the enum but an @sekhmet/issue Issue, which also names the panic: enum/UnexpectedVariant (from the isolating guards and every unwrap; its value is { expected, actual, cause }: the kinds required, the enum, and the payload of the variant found, such as an Err's error, with no cause key for a variant like None that holds none) or enum/ForbiddenVariant (from the eliminating guards; its value is { forbidden, actual, cause }), so the panic reads Panic (enum/UnexpectedVariant). Since the payload is the issue's cause, rendering the issue follows it, so unwrapping an Err whose error is an issue reports that issue too. Code that read the enum from error.cause reads value(cause).actual instead; instanceof Error still holds. @sekhmet/enum now depends on @sekhmet/issue (#164)
