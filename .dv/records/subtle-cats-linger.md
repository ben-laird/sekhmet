---
type: fix
packages:
  - "@sekhmet/panic"
---

A boundary, asPanic and the default hook recognize a Panic from another copy of @sekhmet/primordials (0.1.2 or later), as instanceof Panic does: it is kept as is and reported once, where it was wrapped as Panic (Foreign). Update your @sekhmet packages together (#270)
