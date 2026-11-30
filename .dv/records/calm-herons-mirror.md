---
type: feat!
packages:
  - "@sekhmet/issue"
---

Name Issue's readers and unwraps after IssueState's variants, so the two read the same (value and residue become unhandled and handled; expectResidue, unwrapResidue, residueOr and residueOrElse become expectHandled, unwrapHandled, handledOr and handledOrElse; expectValue, unwrapValue, valueOr and valueOrElse become expectUnhandled, unwrapUnhandled, unhandledOr and unhandledOrElse; inspectResidue and inspect become inspectHandled and inspectUnhandled)
