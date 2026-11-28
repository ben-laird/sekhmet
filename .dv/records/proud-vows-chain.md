---
type: feat!
packages:
  - "@sekhmet/vow"
---

@sekhmet/vow is now the main, method-chaining Vow: a class extending the mini Vow with every operation as a method (map, andThen, zip, zipWith, wait, value, poll, isResolved, isResolvedAnd, isPending) and Vow.fromMini. resolved, vowWithResolver, all and new Vow return main vows, and value and poll return enum's main Option and Poll. The root no longer exports the free functions that became methods: call the method (vow.map(f)), or import the function from @sekhmet/vow/mini, which is unchanged (#111)
