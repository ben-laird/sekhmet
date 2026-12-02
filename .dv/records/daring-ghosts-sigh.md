---
type: fix!
packages:
  - "@sekhmet/schema"
---

The package's own panics are Panics, with the same messages, where they were plain TypeErrors and RangeErrors: Panic (UncopyableSubclass) from annotate, (AsyncGuard) from a guard made by is, (InvalidViewKey) from viewed, (MissingToIssue) from toStandard's validate, (InvalidDivisor) from multipleOf and (AmbiguousWords) from stringbool, each with what broke the rule as its cause. A boundary no longer wraps them as Panic (Foreign), and native coercion no longer reads a guard's panic in an input's own conversion as a failed conversion. Check instanceof Panic, its name or its cause where you checked TypeError or RangeError. Main's Schema.fromMiniView still throws a TypeError (#164)
