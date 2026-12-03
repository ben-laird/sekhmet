---
type: feat!
packages:
  - "@sekhmet/issue"
---

An Issue is now a plain, immutable description with no state: Issue<T> takes one type parameter (the residue R is gone), is covariant in T, and value() returns its T directly. issue({ value, code, message, hint?, docs? }) builds one, and code, message, hint, docs, value, wrap and render are what is left: wrap's value is Wrapped<T>, and render follows causes with no "(handled)" mark. Removed outright, with no replacement in this package: the @sekhmet/issue/state feature (IssueState and its Unhandled and Handled), the @sekhmet/issue/attempt feature (Attempt, AlreadyHandled, Handled, Failed, Panicked and their functions), and the issue functions that read or switched the state: state, unhandled, handled, isUnhandled(And), isHandled(And), attempt, handle, recoverWith (and RecoverWithOptions), toResult, inspectUnhandled, inspectHandled, expectHandled, unwrapHandled, handledOr(Else), expectUnhandled, unwrapUnhandled and unhandledOr(Else), with the paths @sekhmet/issue/issue/mini/handling, …/predicates and …/unwrap. Run a Recovery on the issue's value (recovery.run(issue.value())) and keep its Outcome where you kept the residue; drop the second type argument from Issue and issue (#164)
