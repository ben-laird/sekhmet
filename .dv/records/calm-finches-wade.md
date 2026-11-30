---
type: feat!
packages:
  - "@sekhmet/issue"
---

Main Attempt's unwrapOr and unwrapOrElse infer the residue from the attempt and the fallback together, as mini's do, so Failed("x").unwrapOr(1) type-checks, as does a fallback on a conditional's arms or a narrowed attempt; a fallback that widens the residue (null, another literal, an object literal of one case of a discriminated union) now widens the result, so annotate the result to keep it narrow; a subclass overriding one repeats its signature
