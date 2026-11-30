---
type: feat!
packages:
  - "@sekhmet/effect"
---

Chains of any depth run in linear time on a constant stack: operators return a fourth Continuation variant, Chained, with isChained, chained, expectChained and the rest of the set, so a match on a Continuation needs a Chained arm. Every operator costs a fiber two steps, whether it applies or passes the result on, where passing on cost one: 10 maps over a Failure or 10 orElses over a Success take 22 steps, not 12, a mapOr over a Failure 4, not 3, a throw in the outermost operator 3, not 4, and one under another 6, not 5; at a small fiber stepBudget this can change which side of a zip fails first and whether a cancel lands. An output that isn't a continuation now reaches every waiting operator as an exception
