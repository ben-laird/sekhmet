---
type: feat
packages:
  - "@sekhmet/lifetime"
---

Lifetime's type parameters default to void: Lifetime<T = void, C = void>. A plain Lifetime holds no value and ends with end(), with no argument, where a Lifetime<undefined, undefined> needed end(undefined); a Lifetime<Db> holds a Db and ends the same way. A lifetime with a real cause type still requires it. (#327)
