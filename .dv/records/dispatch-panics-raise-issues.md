---
type: feat!
packages:
  - "@sekhmet/dispatch"
---

The package's panics now carry an @sekhmet/issue issue as their cause, thrown with raiseToPanic, and are named after its code; the panic messages are unchanged, while each issue's message is a stable sentence (A mapped signal's mapping threw earlier, so the signal is poisoned. and A DispatchSignal is built only by its package.). A read of a poisoned mapped signal panics as Panic (dispatch/Poisoned), where it was Panic (Poisoned): its cause is an issue of code dispatch/Poisoned whose value is { cause }, the mapping's original throw, which used to be the panic's cause itself, so read readIssue(panic.cause)?.value() (readIssue from @sekhmet/issue/issue) where you read panic.cause. new DispatchSignal(…) outside the package panics as Panic (dispatch/IllegalConstructor), where it was Panic (IllegalConstructor) with no cause: its cause is an issue of that code whose value is undefined. It now reads its options inside a try, so options that throw when read (a Proxy, a getter) give that Panic instead of their own throw. The package now depends on @sekhmet/issue (#164)
