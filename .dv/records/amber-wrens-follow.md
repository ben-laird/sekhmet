---
type: feat!
packages:
  - "@sekhmet/issue"
---

Name IssueState's unwraps and Attempt's transforms after their variants (expectResidue, unwrapResidue, residueOr and residueOrElse become expectHandled, unwrapHandled, handledOr and handledOrElse; expectValue, unwrapValue, valueOr and valueOrElse become expectUnhandled, unwrapUnhandled, unhandledOr and unhandledOrElse; Attempt's mapErr and inspectErr become mapFailed and inspectFailed), and add Attempt's alreadyHandled and handled accessors
