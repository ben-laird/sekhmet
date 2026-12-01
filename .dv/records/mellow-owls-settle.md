---
type: feat!
packages:
  - "@sekhmet/panic"
---

Main Outcome's unwrapOr and unwrapOrElse take the fallback's type where the receiver has no value, so Err("bad").unwrapOr(0), a conditional's arms and a narrowed Outcome unwrap, and keep the receiver's everywhere else. A subclass that overrides one repeats its signature, a method pulled off its receiver can't be called, and a generic fallback passed by name to a receiver with no value infers unknown
