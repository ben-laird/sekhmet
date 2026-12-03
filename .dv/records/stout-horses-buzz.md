---
type: feat!
packages:
  - "@sekhmet/effect"
---

Main Effect's and, andThen, or and orElse infer what their mini functions do (#237): each is mini's signature with self as a typed this, so values and errors join as in mini (two string-literal errors make a union, the wider of two error classes wins), and the input is still what both steps need. A union of effects whose callback would be handed different values or errors, such as (Effect<I, string, E> | Effect<I, number, E>).andThen(...), no longer compiles, as in mini: annotate it with one type (Effect<I, string | number, E>). Calls that were rejected for widening now compile and widen: annotate the result where the narrower type matters. Explicit type arguments keep their positions; signatures no longer name Decided.
