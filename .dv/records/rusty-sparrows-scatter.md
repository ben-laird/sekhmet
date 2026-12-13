---
type: feat!
packages:
  - "@sekhmet/panic"
---

isPanicHookFailure is replaced by hookFailureInfo(thrown: unknown), which hands out the HookFailureInfo of a Panic (panic/HookFailure) as an Option: Some of the issue's value when thrown is that panic (recognized as before, by its cause issue's code and a value holding payload and thrown, across copies), and None for anything else, never throwing. The root's hookFailureInfo returns the main Option from @sekhmet/enum/option, and @sekhmet/panic/mini's the mini one. isPanicHookFailure is removed outright, with no alias: replace if (isPanicHookFailure(p)) { Issue.fromMini(p.cause).value().payload } with hookFailureInfo(p).map((info) => info.payload) (#346)
