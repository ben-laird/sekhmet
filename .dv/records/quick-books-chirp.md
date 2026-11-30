---
type: feat!
packages:
  - "@sekhmet/effect"
---

Main Effect's and, andThen, or and orElse keep the receiver's input, value and error, and take the next step's only where the receiver leaves them open (never, or an unknown input): a call never makes a union. Two string-literal errors, null on a value type, a misspelled literal, an unknown, a class the receiver's structurally fits, and a step that reads more than the receiver no longer type-check; an explicit type argument widens
