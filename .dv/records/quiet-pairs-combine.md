---
type: feat
packages:
  - "@sekhmet/effect"
---

zipWith runs two effects concurrently, as zip does, and combines their values with a function: zipWith(self, { other, combine }) from mini and from @sekhmet/effect/concurrency (and the root), and effect.zipWith({ other, combine }) on main Effect. combine is given the pair zip yields, combine: ([left, right]) => …, so zipWith is zip, then map with the same callback: it fails, panics, cancels and takes the steps of the two written out, and a throw in combine is an exception, as in any operator. ZipWithParams names its argument (#289)
