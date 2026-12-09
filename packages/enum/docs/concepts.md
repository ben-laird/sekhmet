---
kind: explanation
---

# Concepts

The model behind `@sekhmet/enum`: what an enum value is, how you narrow and
match it, how the main and mini APIs relate, and why enums are
immutable while slots change.

## Variants are tuples

An enum value holds exactly one **variant**: a tuple whose first element is its
**kind** (a string) and whose optional second element is its **value**.

```ts
import type { SomeVariant } from "@sekhmet/enum/core";

const loaded: SomeVariant = ["Loaded", { rows: 3 }]; // [kind, value]
const empty: SomeVariant = ["Empty"]; // [kind]
```

A union of variant tuples describes every state a type can be in. `Split` builds
that union from a record, which reads more easily:

```ts
import type { Split } from "@sekhmet/enum/core";

// Same as: ["Loading"] | ["Loaded", rows: number] | ["Failed", error: Error]
type Load = Split<{
	Loading: [];
	Loaded: [rows: number];
	Failed: [error: Error];
}>;
```

`Enum<T>` is the class that stores one such variant. `Option`, `Result`,
`Either`, `Ordering`, `Latch`, `Poll` and `ControlFlow` are subclasses with
their own variants and constructors (`Some`, `Ok`, `Left`, `Less`, `Active`,
`Ready`, `Break` and so on). The variant sits behind a symbol (see `Struct` in
`@sekhmet/primordials`), so you read it through the functions below rather
than through a property.

## Narrowing

Type guards check the kind and narrow the type:

- `isolate(value, kind)` is true when the value is of that kind;
  `isolateAny(value, kinds)` checks a set of kinds, and
  `isolateAnd(value, kind, predicate)` also tests the value, narrowing it when
  the predicate is itself a type guard.
- `eliminate(value, kind)` is the opposite: true when the value is **not** of
  that kind.
- `assertIsolated` and `assertEliminated` throw instead of returning `false`.
- `union(value)` reads the value of the (narrowed) variant, and
  `unionKinds(value)` its kind.

```ts
import { assertEquals } from "@std/assert";
import { isolate, union } from "@sekhmet/enum/core/mini";
import { type Option, Some } from "@sekhmet/enum/option";

function double(option: Option<number>): number {
	if (isolate(option, "Some")) {
		return union(option) * 2; // narrowed: union is a number here
	}
	return 0;
}

assertEquals(double(Some(4)), 8, "a narrowed Some should double its value");
```

Each feature also has named guards: `isSome`/`isNone`, `isOk`/`isErr`,
`isActive`/`isInactive`, `isReady`/`isPending`, `isBreak`/`isContinue`, and
`isLt`/`isEq`/`isGt` and friends for `Ordering`.

The guards of `Option`, `Result`, `Latch`, `Poll` and `ControlFlow` (with their
`…And` forms, where they have them) narrow two things at once. They narrow the
**variant**, so a later `match` needs only the remaining arms. They also narrow
the **type parameters**, so the value stays an `Option` (or `Result`, …) whose
emptied slot is `never`: after `isNone`, an `Option<number>` is an
`Option<never>`, which fits any `Option<U>`.

```ts
import { assertEquals } from "@std/assert";
import { match } from "@sekhmet/enum/core/mini";
import { None, type Option } from "@sekhmet/enum/option";

const option: Option<number> = None();
if (option.isNone()) {
	assertEquals(
		match(option)({ None: () => "empty" }), // no Some arm
		"empty",
		"a narrowed None should need only the None arm",
	);

	const other: Option<string> = option; // an Option<never> fits any Option

	assertEquals(other.isNone(), true, "the widened option should still be None");
}
```

`Ordering` has no type parameters, so its guards narrow only the variant and
the value stays an `Ordering`. A guard that covers two kinds narrows to both:
after `isLe`, a `match` needs only the `Less` and `Equal` arms.

```ts
import { assertEquals } from "@std/assert";
import { match } from "@sekhmet/enum/core/mini";
import { compareNumbers } from "@sekhmet/enum/ordering";

const ordering = compareNumbers(1, 2);
if (ordering.isLe()) {
	const strict = match(ordering)({ Less: () => true, Equal: () => false }); // no Greater arm

	assertEquals(strict, true, "1 should be strictly less than 2");

	assertEquals(
		ordering.reverse().isGe(), // still an Ordering
		true,
		"the narrowed ordering should still reverse",
	);
}
```

## Matching

`match(value)(arms)` calls the arm for the value's kind with the variant's value
and returns what the arm returns. The arms object must name every kind, so
adding a variant to a type makes every non-exhaustive `match` a type error.

```ts
import { assertEquals } from "@std/assert";
import { Enum, type Split } from "@sekhmet/enum/core";
import { match } from "@sekhmet/enum/core/mini";

type Load = Split<{
	Loading: [];
	Loaded: [rows: number];
	Failed: [error: Error];
}>;

const render = (load: Enum<Load>): string =>
	match(load)({
		Loading: () => "loading…",
		Loaded: (rows) => `${rows} rows`,
		Failed: (error) => `error: ${error.message}`,
	});

assertEquals(
	render(new Enum<Load>("Loaded", 3)),
	"3 rows",
	"a Loaded value should match its Loaded arm",
);
```

The main `Enum` class from `@sekhmet/enum/core` has `match` as a method
(`load.match({ ... })`). `Option`, `Result` and the other types extend the mini
`Enum`, not the main one, so they have no `match` method: use the `match`
function from `@sekhmet/enum/core/mini`, which accepts any enum.

`match` also takes a union of one enum family whose members disagree on their
type parameters, such as a ternary of two `Result`s with different errors. It
reads the union as one enum, so the `Err` arm gets both errors. One family
means one set of kinds (`OneFamily`): a union of a `Result` and an `Option` is
rejected.

```ts
import { assertEquals } from "@std/assert";
import { match } from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";

type NotFound = { kind: "NotFound" };
type Denied = { kind: "Denied" };

const lookup = (
	role: string,
): Result<string, NotFound> | Result<string, Denied> => {
	if (role === "admin") return Ok<string, NotFound>("Ada");
	return Err<string, Denied>({ kind: "Denied" });
};

const said = match(lookup("guest"))({
	Ok: (name) => name,
	Err: (error) => error.kind, // error: NotFound | Denied
});

assertEquals(said, "Denied", "a guest's lookup should be denied");
```

## Main and mini

Each feature ships twice:

| Style | Import                         | Shape                                  |
| ----- | ------------------------------ | -------------------------------------- |
| Main  | `@sekhmet/enum/<feature>`      | a class with methods: `Some(1).map(f)` |
| Mini  | `@sekhmet/enum/<feature>/mini` | free functions: `map(Some(1), f)`      |

Mini is the source of truth. Main is generated from it: every mini function
whose first parameter is the feature's type becomes a method, with the same
behaviour. The rules that follow from that:

- **A main value is a mini value.** The main `Option` extends the mini `Option`,
  so every mini function accepts it.
- **Main methods return main values.** A method whose mini function returns the
  feature's own type returns the main class, so calls chain.
- **Conversions stay in main.** A method that returns another feature's type
  returns that feature's main class: `Some(1).okOr("e")` is a main `Result`,
  `Ok(1).ok()` a main `Option`, and `Active(1).toResult()` a main `Result`.
- **Parameters accept either.** Where a method takes another enum (such as
  `and(other)`), a mini or a main value works.
- **`fromMini` converts.** `Option.fromMini(miniOption)` gives a main view of a
  mini value. The view shares the mini value's state.
- **The types are mini's too.** Main's `and`, `andThen`, `or` and `orElse` are
  mini's signatures with the receiver as `this`, so they infer what mini's
  functions do: the error or value that the receiver and the argument share
  comes from the two together. `None().or(Some(1))` is an `Option<number>`, and a
  `number` falling back to a `null` is an `Option<number | null>`. Two types that
  TypeScript can't join are an error at the call. A `new Map()` or an `any` in
  the argument spreads to the result, so annotate it, or name the type. A union
  of `Result`s whose callback would be handed different types
  (`Result<string, E> | Result<number, E>` with `andThen`) is an error too, as in
  mini: annotate it with one type, `Result<string | number, E>`.
- **A narrowed receiver is read from its variant,** in main and mini alike,
  after `isOk`, `isErr`, `isOkAnd` or `isErrAnd`. With `r` a
  `Result<number, E>`:
  - After `isOk(r)`, the `Ok` value's type is taken for the error too, so a
    next step that names any error, even `r`'s own `E`, is an error at the
    call, though the `Ok` has none. Name the types: `r.and<never, E>(Err(e))`
    in main, `and<number, E, never>(r, Err(e))` in mini.
  - After `isErr(r)`, the error's type is taken for the value, so even a
    default of `r`'s own type, `r.or(Ok(0))` or `r.orElse(() => Ok(0))`, is an
    error. Name the types: `r.or<never, number>(Ok(0))` in main,
    `or<number, E, never>(r, Ok(0))` in mini.
  - In generic code, `isOk(first) ? and(first, next) : undefined` is an error
    even when `next` shares `first`'s `E`. Name the types:
    `first.and<U, E>(next)` in main, `and<T, E, U>(first, next)` in mini.

  Or annotate the receiver back to the whole `Result`
  (`const whole: Result<number, E> = r`), which doesn't narrow.
- **One wrong step can compile,** a TypeScript bug
  ([microsoft/TypeScript#65752](https://github.com/microsoft/TypeScript/issues/65752),
  sekhmet [#285](https://github.com/ben-laird/sekhmet/issues/285)), in main and
  mini alike. In code generic over a `Result`'s types whose value is a union with
  a type parameter in it (`r: Result<T | null, E>`), a fallback of another type
  parameter compiles after one that fits: in one chain
  (`r.orElse(next).orElse(other)`, `r.or(next).or(other)`) or in two calls off
  `r`. Annotating each step, or the function's result, with `Result<T | null, E>`
  doesn't catch it, and the result is typed as holding a `T` while it holds the
  other. Check such fallbacks by hand. The opposite order, `r.or(other)` then
  `r.or(next)`, crashes TypeScript 5.8 to 6.0 ("Debug Failure. No error for last
  overload signature"), where 7.0 reports the error.

```ts
import { assertEquals } from "@std/assert";
import { None, type Option, Some } from "@sekhmet/enum/option";

const counts: Option<Map<string, number>> = None();

const found = None().or(Some(1)); // Option<number>, from the fallback
const nullable = Some(1).or(Some(null)); // Option<number | null>
const emptied: Option<Map<string, number>> = counts.or(Some(new Map()));

// @ts-expect-error a string and a number share no type
const mixed = (): unknown => Some(1).or(Some("a"));

assertEquals(
	[found.unwrap(), nullable.unwrap(), emptied.unwrap().size, typeof mixed],
	[1, 1, 0, "function"],
	"each fallback that type-checks should keep or supply the value",
);
```

Use main for readable chains, and mini where bundle size matters: a bundler
keeps only the mini functions you import, while importing a main class pulls in
all of its methods.

## Enums are immutable; slots change

An enum value never changes: every operation on one returns a new value. That
is what makes two things the type system assumes true:

- **Widening.** An `Option<string>` is an `Option<unknown>`, since nothing can
  insert a number through the wider view.
- **Narrowing.** After `isSome`, the value stays a `Some`, whatever runs next.

To change something, hold an enum in a **slot**. `OptionSlot` holds an `Option`,
and `LatchSlot` a `Latch`:

- `OptionSlot`: `insert`, `getOrInsert`, `getOrInsertWith`, `take`, `takeIf` and
  `replace` make it hold another option. `take` empties the slot and returns the
  option it held.
- `LatchSlot`: the `activate…` and `deactivate…` functions switch it between a
  latch's two states.

A slot's `state()` hands out the enum it holds now as a **snapshot**. A later
write makes the slot hold another value and leaves the snapshot as it was.

```ts
import { assertEquals } from "@std/assert";
import { None, Some } from "@sekhmet/enum/option";
import { optionSlot } from "@sekhmet/enum/option-slot";

const slot = optionSlot(Some("job"));
const held = slot.state();
const taken = slot.take();

assertEquals(taken, Some("job"), "take should return what the slot held");

assertEquals(slot.state(), None(), "take should leave the slot empty");

assertEquals(held, Some("job"), "the earlier snapshot should not change");
```

A slot gives up what an enum can assume:

- **It is invariant.** An `OptionSlot<string>` is not an `OptionSlot<unknown>`:
  the wider view could insert a number.
- **Its predicates don't narrow.** `slot.isSome()` is a plain boolean, which the
  next write can make untrue. Narrow the snapshot instead.

```ts
import { assertEquals } from "@std/assert";
import { union } from "@sekhmet/enum/core/mini";
import { Active } from "@sekhmet/enum/latch";
import { latchSlot } from "@sekhmet/enum/latch-slot";

const server = latchSlot<number, string>(Active(8080));
const latch = server.state();

if (latch.isActive()) {
	server.deactivate("stopped");
	const port: number = union(latch); // the snapshot is still active

	assertEquals(port, 8080, "the snapshot should keep its port");
}

assertEquals(server.isActive(), false, "the slot should be inactive");
```

A type written by hand can still get past a slot's invariance. TypeScript checks
a method's parameters bivariantly everywhere, so a view with a wider method (`{
insert(value: unknown): unknown }`, or a `Struct` whose params declare `accepts`
as a method) takes an `OptionSlot<string>`, and writing through it puts in a
value that isn't a string. And `getStructParams` reaches a slot's params, whose
`state` a wider type can assign. Don't view a slot through such a type, or write
to its params.

Two packages' enums still change in place:

- **`Vow`** (from `@sekhmet/vow`), by design, and once: from pending to
  resolved. Only its resolver writes to it, so widening is safe, and what
  `isResolved` narrows stays true. Its `isPending` returns a plain `boolean`,
  since a pending vow can resolve at any time.
- **`@sekhmet/effect`'s `FiberState` and `SchedulerState`**, until
  [#209](https://github.com/ben-laird/sekhmet/issues/209) makes them snapshots.

## Panics

`unwrap`, `expect` and the `assert*` guards panic when the value is not of the
kind they require: they throw a `Panic` whose message is the one you gave (or a
default naming the kinds), and whose cause is an `Issue` describing the
mismatch. Its code is `enum/UnexpectedVariant` when the value is none of the
kinds required (an unwrap, `assertIsolated`, `assertAnyIsolated`), with the
value `{ expected, actual, cause }` (`UnexpectedVariantInfo`), or `enum/ForbiddenVariant` when it is one
of the kinds ruled out (`assertEliminated`, `assertAllEliminated`), with the
value `{ forbidden, actual, cause }` (`ForbiddenVariantInfo`): the kinds as an array, the enum itself,
and the payload of the variant found as the `cause` (an `Err`'s error, a
`Left`'s value), left out when that variant holds none, as `None` doesn't. The
panic is named after the code, `Panic (enum/UnexpectedVariant)`.

Since the payload is the issue's `cause`, `render` follows it: unwrapping an
`Err` whose error is itself an issue reports that issue on a `caused by` line.

These calls state an invariant ("this cannot be `None` here"); a panic means the
program is wrong. For expected absence or failure, use `unwrapOr`, `mapOr`,
`match` or a guard.

```ts
import { assertEquals, assertThrows } from "@std/assert";
import { None } from "@sekhmet/enum/option";
import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";

const missing = None<string>();

const thrown = assertThrows(
	() => missing.expect("config must be loaded"),
	Panic,
	"config must be loaded",
	"expect on a None should panic with its message",
);

const cause = readIssue(thrown.cause);

assertEquals(
	cause?.code(),
	"enum/UnexpectedVariant",
	"the panic's cause should be an issue saying the variant was unexpected",
);

assertEquals(
	cause?.value(),
	{ expected: ["Some"], actual: missing },
	"the issue should hold the kind expected and the enum found",
);
```

## The types at a glance

| Type               | Variants                   | Use it for                        |
| ------------------ | -------------------------- | --------------------------------- |
| `Option<T>`        | `Some(T)`, `None`          | a value that may be absent        |
| `Result<T,E>`      | `Ok(T)`, `Err(E)`          | an operation that can fail        |
| `Either<L,R>`      | `Left(L)`, `Right(R)`      | a value of one of two types       |
| `Ordering`         | `Less`, `Equal`, `Greater` | the outcome of a comparison       |
| `Latch<A,I>`       | `Active(A)`, `Inactive(I)` | where a two-state system stands   |
| `Poll<T>`          | `Ready(T)`, `Pending`      | a value that may not be ready yet |
| `ControlFlow<B,C>` | `Continue(C)`, `Break(B)`  | going on or exiting early         |
| `Enum<T>`          | any `Split<{ ... }>`       | your own sum types                |
