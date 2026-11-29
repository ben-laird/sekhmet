---
type: fix!
packages:
  - "@sekhmet/panic"
---

This reverses 0.3.0's promise that a throwing dependent of an async catchUnwind vow is "reported throw by throw, not as the vow's AggregateError". The runtime no longer unpacks any AggregateError: reporting is once per boundary by identity, and no error class is treated specially. With @sekhmet/vow rethrowing a single dependent's throw unchanged, one throwing dependent is still reported as itself, so one that unwraps an already-reported Panicked is not reported again, and panics.catchUnwind(() => resolve(x)) now reports a single throwing waiter once. Two or more throws in one resolve now reach the hook as one AggregateError, and a panic inside it may be reported again. Also fixed: in an async double fault (the hook throws for a rejection, then for a dependent), the first Panic (PanicHook) is the one that escapes; later hook failures are dropped, though their payloads were still passed to the hook (#125)
