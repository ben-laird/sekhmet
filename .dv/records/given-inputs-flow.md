---
type: feat
packages:
  - "@sekhmet/effect"
---

Add ask, mapInput and provide to @sekhmet/effect's effect feature, as mini functions and in main: ask() is an effect that succeeds with its own input, to start an effect that reads its dependencies; effect.mapInput(adapt) runs an effect with the input adapt makes from the one it is given; and effect.provide(input) gives an effect its whole input, so that it reads nothing from the runtime. ask costs what a Success does, and mapInput and provide one step each (#289).
