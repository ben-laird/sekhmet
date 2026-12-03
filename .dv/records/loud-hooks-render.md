---
type: feat!
packages:
  - "@sekhmet/panic"
---

Panic's own panics carry an issue (`@sekhmet/issue`, now a dependency) as their cause, and the default hook renders one. defaultPanicHook prints a panic whose cause is an issue (from any copy of @sekhmet/issue) as its header and frames, then render's text (code: message, hint, docs and the caused-by chain), instead of handing the issue's struct to the console. Breaking: the panic a boundary throws when its hook throws is now named `Panic (panic/PanicHookFailure)` (it was `Panic (PanicHook)`), and its cause is an issue coded `panic/PanicHookFailure` whose value is the PanicHookFailure `{ payload, thrown }`, not that object itself. isPanicHookFailure narrows to `Panic<Issue<PanicHookFailure>>`, so read `value(payload.cause).payload` (or `Issue.fromMini(payload.cause).value()` in main) where you read `payload.cause.payload`. It recognizes a hook failure by its cause issue's code, so it accepts one thrown by another copy of the package, and a Panic built by hand with that cause too. panicResult and fromCaught, handed the Err their type rules out, panic as `Panic (panic/RuledOutErr)` with an issue holding `{ conversion, error }` (they panicked as `Panic (Outcome)` with no cause). (#164, #276)
