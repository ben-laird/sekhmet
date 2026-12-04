---
type: feat
packages:
  - "@sekhmet/panic"
---

Add `describeThrown(thrown)`, exported from `@sekhmet/panic`, `@sekhmet/panic/mini` and `@sekhmet/panic/mini/describe`: it describes any value as text for a panic's message, and never throws. An error-like object reads as `name: message`, any other object as its tag (`[object Object]`) without calling its `toString`, and a primitive as its string (a Symbol as `Symbol(description)`, the empty string as `an empty string`). A Proxy whose traps throw, a revoked Proxy, a throwing getter, `toString` or `Symbol.toStringTag`, and a null-prototype object all still give text (`an unreadable object` when nothing can be read). It is what the panic package already used to build its foreign wrapper's, hook failure's and `panic/RuledOutErr`'s messages, now public so every package builds messages from runtime values the same way. (#164)
