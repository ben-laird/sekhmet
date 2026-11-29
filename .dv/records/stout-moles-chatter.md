---
type: feat
packages:
  - "@sekhmet/enum"
---

Add FailureMode (FailedOpen/FailedClosed), the decision a failing guard makes (#101), at @sekhmet/enum/failure-mode: predicates with their …And forms, open and closed accessors returning an Option, unwraps, map (both sides of a FailureMode<T, T>), mapOpen and mapClosed, and toEither/fromEither. Its two variants are symmetric, so its names follow Either: the fallbacks are openOr and closedOr, not unwrapOpenOr, and it has no or/orElse (owner, 2026-11-29)
