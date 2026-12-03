---
type: feat!
packages:
  - "@sekhmet/workflow"
---

Every helper's panic now carries an @sekhmet/issue issue as its cause, thrown with raiseToPanic: the issue's code is workflow/Todo, workflow/Unimplemented, workflow/Unreachable or workflow/Invariant (for invariant, invariantEqual, defined and satisfies), its message is the panic message's header line, and its value is the record that used to be the panic's cause (TodoCause, UnimplementedCause, UnreachableCause or InvariantCause, unchanged). The panic is named after the code, so Panic (Todo) is now Panic (workflow/Todo), and so on; the messages are unchanged. isTodoPanic, isUnimplementedPanic, isUnreachablePanic and isInvariantPanic now recognize a panic by its cause issue's code: they check instanceof Panic, then read the cause once as an issue, so they accept a panic and an issue from another copy of the packages, and never throw. Any Panic whose cause is an issue with the code passes, even one built by hand. They narrow to Panic<Issue<TodoCause>> and so on, with the mini Issue: replace payload.cause.description with Issue.fromMini(payload.cause).value().description (Issue from @sekhmet/issue/issue), or value(payload.cause).description with the mini value. The package now depends on @sekhmet/issue (#164, #276)
