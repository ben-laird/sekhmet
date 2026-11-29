---
type: feat!
packages:
  - "@sekhmet/schema"
---

The main Schema's parse now returns a main Vow (from @sekhmet/vow) of a main Outcome, instead of a mini Vow of a main Outcome, so a parse chains end to end: (await schema.parse({ input, panics }).wait()).unwrap(), or schema.parse({ input, panics }).poll().expectReady("sync"). A main Vow subclasses the mini one, so wait and the other @sekhmet/vow/mini functions still accept it. The mini parse from @sekhmet/schema/core/mini is unchanged (#109)
