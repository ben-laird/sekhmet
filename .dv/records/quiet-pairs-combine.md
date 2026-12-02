---
type: feat
packages:
  - "@sekhmet/effect"
---

zipWith runs two effects concurrently, as zip does, and combines their values with a function: zipWith(self, { other, combine }) from mini and from @sekhmet/effect/concurrency (and the root), and effect.zipWith({ other, combine }) on main Effect. It is zip, then map over the pair, so it fails, panics, cancels and takes the steps of the two written out, and a throw in combine is an exception, as in any operator. ZipWithParams names its argument (#289)
