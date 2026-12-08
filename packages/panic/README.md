# @sekhmet/panic

Rust-style panics for TypeScript. `@sekhmet/panic` gives you a structured
`Panic` for broken invariants, and a **panic runtime** that splits reporting a
panic (the panic hook) from recovering from one (`catchUnwind`), the way Rust's
`std::panic` does.

In Sekhmet, errors are values (`Result`), and `throw` means panic.

`Panic`, `panic` and `panicWithoutCause` live in `@sekhmet/primordials/panic`,
so that packages below this one can panic too, and are re-exported here. It is
Rust's layering: `panic!` is in `core`, and `catch_unwind` and the hook are in
`std::panic`. Import them from `@sekhmet/panic`.

## Features

1. **Reporting and recovery are separate.** The hook only reports; the
   boundary recovers and hands you a `Vow` of an `Outcome`, which keeps a
   caught panic apart from an expected error. Sync work settles that vow
   before `catchUnwind` returns, and async work settles it later.
2. **No global state.** There is no default runtime and no module-level hook.
   You create a runtime and run your program inside it.
3. **Reported once per runtime.** Each runtime reports a panic once, however
   many of its boundaries it passes through. A foreign throw (an `Error`, a
   string, anything that is no `Panic`) is wrapped in a `Panic` at the first
   boundary, with the thrown value as its `cause`, so it is reported once too.
4. **Bugs stay apart from expected errors.** `Outcome<T, P>`
   (`@sekhmet/panic/outcome`) holds `Ok(T)` or `Panicked(P)`. `Ok` means
   "returned without panicking", as in Rust's `catch_unwind`: work that can
   fail returns a `Result`, so its boundary settles an
   `Outcome<Result<T, E>, P>`, and an expected error lives in that `Result`.
   The outcome's combinators pass a panic through untouched, so handling an
   expected error never swallows a bug.

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/panic).

```sh
deno add jsr:@sekhmet/panic
```

Update your `@sekhmet` packages together when you move to 0.6.0. A lockfile
that holds `@sekhmet/primordials` 0.1.0 keeps it beside the newer copy this
release asks for, and the two can't read each other's values: the main
`catchUnwind` then fails with `Cannot read properties of undefined (reading
'variant')` ([Concepts](./docs/concepts.md#update-your-sekhmet-packages-together)).

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/panic      # npm
pnpm dlx jsr add @sekhmet/panic # pnpm
yarn dlx jsr add @sekhmet/panic # yarn
bunx jsr add @sekhmet/panic     # bun
```

## Example

```ts
import { definePanicRuntime, Panic, panic } from "@sekhmet/panic";
import * as result from "@sekhmet/enum/result";
import { assertEquals } from "@std/assert";

const runtime = definePanicRuntime();

function main(): result.Result<number, string> {
	panic({ message: "config is missing a port", cause: null });
}

// Every throw inside main is reported once (to console.error by default),
// then settled as Panicked; main is sync, so the vow is settled at once.
// main can fail, so it returns a Result, and recover turns the panic into
// one of the app's own errors.
const exit = runtime
	.catchUnwind(main)
	.poll()
	.expectReady("main is sync")
	.recover((payload) => {
		return result.Err(
			payload instanceof Panic ? payload.message : "unknown failure",
		);
	});
// {}

assertEquals(
	exit,
	result.Err("config is missing a port"),
	"the panic should be recovered as the app's error",
);
```

The root is the main, method-chaining API: its runtime's `catchUnwind`
settles a main `Vow` of a main `Outcome`. `@sekhmet/panic/mini` has the
tree-shakable forms, whose runtime settles mini values. A main runtime passes
wherever a mini `PanicBoundary` is expected, so an API that takes a boundary
types it with the mini one and accepts both.

### Outcome

```ts
import { Err, type Result } from "@sekhmet/enum/result";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome";
import { assertEquals, assertThrows } from "@std/assert";

// Fallible work under a boundary: an Outcome of the Result it returned
const failed: Outcome<Result<number, string>> = Ok(Err("not found"));
const bug: Outcome<Result<number, string>> = Panicked(
	new RangeError("too big"),
);

const next = Ok(20).map((n) => n + 1);

assertEquals(next.unwrap(), 21, "an Ok should give its mapped value");

// A fallback stands in for an expected error, on the Result...
assertEquals(failed.unwrap().unwrapOr(0), 0, "an Err should give the fallback");

// ...but never for a bug: unwrap throws the panic again
assertThrows(
	() => bug.unwrap().unwrapOr(0),
	RangeError,
	"too big",
	"a Panicked should throw its payload, not give the fallback",
);
```

## Learn more

- **Tutorial:** [Getting started](./docs/getting-started.md) runs a program in
  a runtime, panics, watches the hook report it and recovers with a fallback.
- **How-to guides:** [Recipes](./docs/recipes.md) for running a program in a
  runtime, reporting to a logger, chaining hooks, turning a panic into an app
  error, recovering from async work, passing a panic to an outer boundary,
  attaching a cause, keeping your own metadata about panics and recognizing a
  hook that failed.
- **Explanation:** [Concepts](./docs/concepts.md) covers panics versus error
  values, why reporting and recovery are separate, why a foreign throw is
  wrapped, how `Outcome` keeps bugs apart from expected errors, one runtime
  per program with no global state, why each panic is reported once per
  runtime, and what happens when the hook throws.
- **Reference:** the [API reference on JSR](https://jsr.io/@sekhmet/panic/doc)
  documents every export and maps each Rust `std::panic` item to its
  counterpart.

For the design and its history, see the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/panic.md).

The guides are also on the
[docs site](https://ben-laird.github.io/sekhmet/panic/).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/panic/LICENSE.md).
