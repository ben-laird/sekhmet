---
type: feat!
packages:
  - "@sekhmet/schema"
---

The main annotation and customData from @sekhmet/schema/core now return a main Option (from @sekhmet/enum/option) instead of a mini one, so a read chains: annotation({ schema, key }).unwrapOr(fallback). A main Option subclasses the mini one, so the @sekhmet/enum/option/mini functions still accept it. The mini functions from @sekhmet/schema/core/mini are unchanged (#109)
