---
type: feat!
packages:
  - "@sekhmet/enum"
---

Main's Option.or and orElse, and Result's and, andThen, or and orElse, infer what their mini functions do (#237): each is mini's signature with self as a typed this, so the receiver and the argument join as in mini (two string-literal errors make a union, a null fallback widens a value, the wider of two classes wins). Decided and @sekhmet/enum/decided are removed: drop imports of it, and annotations that spelled it. A union of Results whose callback would be handed different types, such as (Result<string, E> | Result<number, E>).andThen(...), no longer compiles, as in mini: annotate it with one type (Result<string | number, E>). Calls that were rejected for widening (a null, a second literal, any, an empty Map) now compile and widen: annotate the result where the narrower type matters. Mini's and, andThen, or and orElse on Result infer from a receiver a predicate narrowed (after isOk, and(r, Err(x)) leaves the error to the next step) and from a union that disagrees on a type they don't use; new exports: Weak and Erased from @sekhmet/enum/core, SelfResult from @sekhmet/enum/result.
