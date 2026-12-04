---
type: feat
packages:
  - "@sekhmet/enum"
---

Export the facts of enum's two issues as `UnexpectedVariantInfo` (`{ expected, actual, cause? }`, the value of an `enum/UnexpectedVariant` issue) and `ForbiddenVariantInfo` (`{ forbidden, actual, cause? }`, of an `enum/ForbiddenVariant` issue), from `@sekhmet/enum/core`, `@sekhmet/enum/core/mini`, `…/mini/isolate` and `…/mini/eliminate`, so code that reads a failed unwrap's cause with `readIssue` can name the type it reads. (#164)
