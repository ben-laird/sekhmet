---
type: feat!
packages:
  - "@sekhmet/panic"
---

Main Outcome's unwrapOr and unwrapOrElse infer the value from the receiver and the fallback together, as mini's do, so Err("bad").unwrapOr(0) and unwrapOr(null) type-check; a bare fallback may now widen the value (unwrapOrElse(() => "off") on "on" | "off" is a string, unwrapOr(new Map()) is a Map<any, any>, and a computed tagged object no longer type-checks), so annotate the result or pass the value as a type argument
