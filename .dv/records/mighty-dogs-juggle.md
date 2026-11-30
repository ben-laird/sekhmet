---
type: feat!
packages:
  - "@sekhmet/effect"
---

Success and Failure are generic in the input, value and error, as Ok and Err are, so they fit under any input; an explicit Failure<X>(error) still compiles, but X is now the value and the error is unknown, so write Failure<never, X>(error)
