---
type: fix!
packages:
  - "@sekhmet/effect"
---

joinEffect (the Fiber method, concurrency's function and mini's) reads nothing of its input and is now typed so: generic in its input, unknown by default, where it was void, so a joined fiber fits in a chain that reads a Config. JoinedEffect takes the input as a third type argument. An effect inferred from it no longer takes an Effect<void, …> where its own type decides the input: on the right of its zip, in andThen<U>(…) or orElse<F>(…) with the input left out, or assigned later to a let, array or Map inferred from it; nor is an Effect<void, …> a JoinedEffect<T, E>. Name the input: joinEffect<void>() or JoinedEffect<T, E, void> (#258)
