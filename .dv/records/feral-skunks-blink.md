---
type: feat!
packages:
  - "@sekhmet/workflow"
---

The panic guards are replaced by info accessors that hand out a main Option of the info: isTodoPanic, isUnimplementedPanic, isUnreachablePanic and isInvariantPanic are removed outright, with no aliases, for todoInfo, unimplementedInfo, unreachableInfo and invariantInfo, each (thrown: unknown) => Option<…Info> with the main Option from @sekhmet/enum/option. Each recognizes the panic exactly as its guard did (instanceof Panic, then the cause issue's code and the info's fields and types, across copies) and returns Some of the issue's value, or None for anything else, never throwing. Replace if (isTodoPanic(p)) { Issue.fromMini(p.cause).value().description } with todoInfo(p).inspect(({ description }) => …), or todoInfo(p).expect(…). The package now depends on @sekhmet/enum (#346)
