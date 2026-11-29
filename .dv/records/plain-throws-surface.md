---
type: feat!
packages:
  - "@sekhmet/vow"
---

When exactly one dependent throws, resolve now rethrows that value unchanged instead of wrapping it in a one-element AggregateError, so its identity survives and a panic boundary recognizes a payload it already reported. A caller that caught resolve's AggregateError for a single throw now gets the throw itself. Two or more throws are still one plain AggregateError of them. Derived vows (map, andThen, zip, zipWith, all) follow the same rule at each level, so a single throw anywhere in a chain surfaces unchanged at the top (#125)
