---
type: feat!
packages:
  - "@sekhmet/enum"
---

Main Option's or and orElse, and Result's and, andThen, or and orElse, keep the receiver's type, and take the argument's only where the receiver's is never: counts.or(Some(new Map())) keeps its Map<string, number>, and a call never makes a union. Two literals of one primitive, null on a value type, a misspelled literal, an unknown, and a class the receiver's structurally fits no longer type-check as an argument; or<number | null>(…) widens. @sekhmet/enum/decided exports the types that main's signatures name (Accepted, Decided, DecidedInput, WhenInputOpen)
