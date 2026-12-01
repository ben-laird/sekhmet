---
type: fix
packages:
  - "@sekhmet/enum"
---

Decided<Self, Arg> accepts a generic Self whatever Arg is, so in code generic over a main Option, Result or Effect a chain type-checks after a step declared to have no error or no value (result.andThen(keep).andThen(next), where keep returns a Result<T, never>), and a Result<T, E | NotFound> still takes an Err(new NotFound()) after a step that fails with E. Every concrete type is unchanged
