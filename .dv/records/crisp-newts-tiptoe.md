---
type: feat!
packages:
  - "@sekhmet/lifetime"
---

isSetupTeardownPanic is replaced by setupTeardownFailedInfo(thrown: unknown): Option<SetupTeardownFailedInfo>, with the main Option from @sekhmet/enum/option: Some of the issue's value when thrown is the Panic (lifetime/SetupTeardownFailed) start settles with (recognized as before, by its cause issue's code and the info's fields and types, across copies), and None for anything else, never throwing. isSetupTeardownPanic is removed outright, with no alias: replace value(p.cause) after the guard with setupTeardownFailedInfo(p).expect(…) (#346)
