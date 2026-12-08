---
type: feat!
packages:
  - "@sekhmet/schema"
---

parse returns a Vow<Outcome<Result<O, E>>> on @sekhmet/panic's two-variant Outcome (was Vow<Outcome<O, E, unknown>>): Ok with the parse's Result, the output or the expected error, or Panicked when user code in the schema threw. Main's parse hands out a main Outcome of a main Result, whose error is main. A Runner, and so new Schema({ run }), returns the same shape. Read a parse with parsed.unwrap().unwrap() or parsed.unwrap().unwrapErr() in main, or with unwrap and unwrapErr from @sekhmet/enum/result/mini over unwrap from @sekhmet/panic/outcome/mini. parseSync is unchanged. (#311)
