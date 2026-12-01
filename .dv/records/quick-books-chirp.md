---
type: feat!
packages:
  - "@sekhmet/effect"
---

Main Effect's and, andThen, or and orElse keep the receiver's value and error, and take the next step's only where the receiver's is never: a call never makes a union. The input is still inferred from both steps. Two string-literal errors, null on a value type, a misspelled literal, an unknown, and a class the receiver's structurally fits no longer type-check; an explicit type argument widens
