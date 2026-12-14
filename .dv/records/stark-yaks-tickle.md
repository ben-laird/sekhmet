---
type: fix
packages:
  - "@sekhmet/lifetime"
---

Making and ending a child no longer gets slower the deeper its parent sits: adopt walked the parent's whole owner chain for its cycle check, even for a new child. A lifetime that has never adopted owns nothing, so it is let in without the walk, and child() costs the same at any depth. (#366)
