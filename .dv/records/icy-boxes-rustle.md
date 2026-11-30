---
type: feat!
packages:
  - "@sekhmet/effect"
---

Main Effect's and, andThen, or and orElse infer what both steps supply, as mini's do, so a step that can't fail may be followed by one that can; an effect that is a union of Effects must have one type before it is chained
