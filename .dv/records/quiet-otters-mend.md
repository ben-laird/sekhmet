---
type: feat!
packages:
  - "@sekhmet/issue"
---

Main Recovery's orElse keeps the receiver's residue, and takes the built recovery's only where the receiver has none (a fail): a fallback that would widen it (a wider declared union, null, another literal, an unrelated class the receiver's fits) no longer type-checks, so name the wider type (orElse<F, T, R>) or annotate the receiver; a precise residue (Map<string, number>, an optional field) is no longer loosened; one explicit type argument, the built recovery's error, is accepted, and the order is F, T, R instead of T, R, E, F; arms that fail with unrelated errors are accepted; a subclass overriding it repeats its signature; a fallback with a main recovery in one arm and a mini one in the other needs its return type annotated; in code generic over R | NotFound, after one fallback that has only one part of the residue and one that has only the other, a fallback that leaves it open, as a generic builder does and a fail doesn't, needs an annotation on what it returns, and after one part an instanceof doesn't narrow the residue; and on TypeScript 5.8 and older a fresh literal, tuple or tagged object is rejected (name its type)
