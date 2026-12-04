---
type: feat!
packages:
  - "@sekhmet/effect"
---

Every panic the package raises now carries an @sekhmet/issue issue as its cause and is named after the issue's code. A refused step budget throws Panic (effect/InvalidStepBudget), where it was Panic (InvalidStepBudget) with the budget as its cause; the issue's value is { owner, stepBudget }. A step that returns no continuation ends its fiber Panicked with Panic (effect/NotAContinuation), where it was Panic (NotAContinuation) with the value as its cause; the issue's value is { returned }. The panic messages are unchanged, and building them never throws: a budget that isn't a number is named by its type, and a step that returns a Proxy whose traps throw now ends its fiber Panicked instead of throwing out of the turn and leaving the fiber Running. Several raw tasks that throw out of a scheduler's turns now leave as one Panic (effect/SeveralTasksThrew), whose issue holds every throw in the order the tasks ran as { thrown }, instead of a plain AggregateError; a single throw still leaves unchanged. Every failed expect… and unwrap… of Continuation, EffectError, FiberError and FiberState throws Panic (enum/UnexpectedVariant), with enum's issue holding the expected kind, the value and its payload, where the cause used to be the value itself. Read a cause with readIssue and check its code (#164).
