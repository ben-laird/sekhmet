---
type: feat!
packages:
  - "@sekhmet/enum"
---

Name FailureMode's unwraps and transforms after their variants (expectOpen, unwrapOpen, openOr, openOrElse, mapOpen and inspectOpen become expectFailedOpen, unwrapFailedOpen, failedOpenOr, failedOpenOrElse, mapFailedOpen and inspectFailedOpen, and the same for Closed), and add Poll's ready accessor
