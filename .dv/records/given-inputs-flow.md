---
type: feat
packages:
  - "@sekhmet/effect"
---

Add mapInput and provide to @sekhmet/effect's effect feature, as mini functions and main methods: effect.mapInput(adapt) runs an effect with the input adapt makes from the one it is given, and effect.provide(input) gives an effect its whole input, so that it reads nothing from the runtime. Each costs a fiber one step (#289).
