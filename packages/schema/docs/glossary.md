---
kind: reference
---

# Glossary

The terms of `@sekhmet/schema`'s ubiquitous language, each named the way the
code names it. The [concepts](./concepts.md) guide explains how they fit
together. Terms Sekhmet's packages share, such as [`Panic`](../../../docs/glossary.md#panic),
[panic runtime](../../../docs/glossary.md#panic-runtime) and
[boundary](../../../docs/glossary.md#panic-boundary), [`Outcome`](../../../docs/glossary.md#outcome),
[`Vow`](../../../docs/glossary.md#vow), [`Option`](../../../docs/glossary.md#option),
[`Result`](../../../docs/glossary.md#result), [enum](../../../docs/glossary.md#enum) and
[variant](../../../docs/glossary.md#variant), [`Struct`](../../../docs/glossary.md#struct), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## Schemas and parsing

- **Schema** (`Schema<I, O, E>`): a parser from an input `I` to an output `O`
  or an error `E`, all three typed, together with its node and annotations.
  It is covariant in `O` and `E`.
- **Parser** (`Parser<I, O, E>`): the function a hand-written schema wraps,
  `(input) => Result | PromiseLike<Result>`. A parser that throws or rejects
  has a bug, and its parse panics.
- **Parse** (`parse(schema, { input, panics })`): runs a schema under a panic
  boundary and returns a `Vow` of an `Outcome`: `Ok(output)`, `Err(error)`,
  or `Panicked` with the panic of what the schema's code threw. The vow is already
  resolved when every step finished synchronously.
- **Parse sync** (`parseSync`): parses at once to a `Result`, failing with a
  `ParseSyncError` instead of waiting.
- **Parse sync error** (`ParseSyncError<E>`, from
  `@sekhmet/schema/parse-sync-error`): why `parseSync` gave no output:
  `ParseError(error)` when the schema rejected the input, or
  `UnexpectedAsyncParse` when the schema needed a promise. Test it with
  `isParseError` or `isUnexpectedAsyncParse`, read the error with `parseError`,
  or take it with `expectParseError` and the `unwrapParseError…` set. An
  async parse is abandoned, not cancelled.
- **Input, output, error** (`Input<S>`, `Output<S>` or `Infer<S>`,
  `ErrorOf<S>`): the three types a schema is parameterized by, read back
  from a schema type.
- **Guard** (`is(schema, { panics })`): a type guard that keeps the values a
  schema accepts. It panics on a schema that parses asynchronously, since a
  guard can't wait.

## Transforms

- **Transform**: a schema made from another by a step that runs on its
  outcome: `map`, `mapErr`, `andThen`, `orElse`, `filter`, `inspect`,
  `inspectErr` or `preprocess` (the `TransformStep`). Its `inner` is the
  schema it transforms. A transform's callback may return a promise, which
  makes the parse asynchronous.
- **Pipe** (`pipe`): runs one schema on another's output, so a schema of
  JSON text can feed an object schema. The compiler checks that the second
  accepts what the first produces.
- **Filter** (`filter({ predicate, error })`): keeps an output that passes a
  predicate and fails with `error` otherwise; the check for a value only the
  caller can judge, such as a mapped one.
- **Preprocess** (`preprocess`): converts the raw input before a schema
  parses it, so its callback's parameter becomes the new input type. It
  can't fail.

## Issues

- **Schema issue** (`SchemaIssue`): the error of a built-in schema, an enum
  whose variant is the reason (`InvalidType`, `InvalidValue`,
  `InvalidFormat`, `TooSmall`, `TooBig`, `NotMultipleOf`, `UnknownKey`,
  `InvalidUnion`, `Custom`) and whose payload carries what a message needs,
  including the rejected input. From `@sekhmet/schema/issue`: each variant
  has a constructor of its name, an `is…` predicate, an accessor of its name
  in camelCase (`tooSmall`) and unwraps, and `input` reads the rejected
  value of any of them.
- **Main error** (`MainError<E>`, `toMainError`): a schema's error with every
  `SchemaIssue` in it, however deep in `Issues`, as the main class. A schema
  holds mini issues; the main `parse` and `parseSync` hand them out main.
- **Format issue** (`formatIssue`): renders a `SchemaIssue` as an English
  message. The wording lives here, apart from the data, so a caller can say
  it another way.
- **Issues** (`Issues<E>`): a composite's error, a non-empty list of every
  failure from every child, each located by its path. A child's issues are
  flattened into the parent's, so however deep the structure, it is one list.
- **Path** (`path`): the keys and indices from the root input to the value
  that failed, one per located issue. `entries` lists each issue with its
  path, and `prefix` prepends a key to every path.
- **Type name** (`typeName`, `TypeName`): the name an issue gives the type it
  received, such as `"null"`, `"array"`, `"nan"` or `"invalid date"`, finer
  than `typeof`.

## Primitives and options

- **Primitive**: a leaf schema of one JavaScript type: `string`, `number`,
  `bigint`, `boolean`, `date`, `symbol`, `literal`, `null_`, `undefined_`,
  `unknown` and `never`. A primitive accepts only its own type unless asked
  to coerce.
- **Option**: a check or transform passed to the schema it refines, such as
  `number({ int: true, min: 0 })`, rather than a method chained on it. The
  schema records its options as passed, so tools can read them. (This is a
  schema's option object, not `@sekhmet/enum`'s
  [`Option`](../../../docs/glossary.md#option).)
- **Check**: an option that keeps or rejects a value, such as `minLength`,
  `format` or `multipleOf`. Checks run after coercion and the string
  transforms, on the transformed value, and a primitive reports the first
  that fails, in a documented order.
- **Bound** (`Bound<T>`): a limit given as a value, inclusive, or as
  `{ value, inclusive }`. One field per side holds one bound, so a schema
  can't carry two that contradict.
- **Coerce** (`coerce`, `CoerceMode`): converting an input of another type
  before the checks. `coerce: true` converts only what unambiguously means a
  value of the type; `coerce: "native"` uses JavaScript's own `Number()`,
  `String()` or `Boolean()`, traps included.
- **Format** (`StringFormat`): a named string shape a `string` schema
  checks, such as `"email"`, `"uuid"` or an ISO date or time, failing with
  `InvalidFormat`.
- **Stringbool** (`stringbool`): a schema from a word to a boolean, by a list
  of truthy and falsy words (`STRINGBOOL_TRUTHY`, `STRINGBOOL_FALSY`), case
  insensitive; any other word fails.

## Composites and modifiers

- **Composite**: a schema built from child schemas: `object`, `array`,
  `tuple`, `record`, `union`, `discriminatedUnion`, `enumOf` and `lazy`. It
  reports every child that fails, as `Issues`, and settles synchronously when
  every child does.
- **Shape** (`Shape`): an object schema's fields, a record of schemas or of
  `{ schema, key }` fields. Declared on its own with `satisfies Shape`, it
  can be reused and reshaped.
- **Key presence** (`KeyPresence`): whether an object field's key may be
  missing, `"required"` (the default) or `"optional"`. It is apart from the
  value: `optional(string())` lets the value be `undefined` but still
  requires the key.
- **Unknown keys** (`UnknownKeys`): what an object does with keys its shape
  doesn't declare: `"strip"` them (the default), report each as an
  `UnknownKey` issue (`"strict"`), or copy them through unchecked
  (`"passthrough"`).
- **Discriminated union** (`discriminatedUnion({ key, options })`): a union
  that reads one field first and parses with that case's schema only, so a
  failure reports that case's issues.
- **Lazy** (`lazy`): a schema read through a thunk, so a recursive schema can
  refer to itself.
- **Modifier**: a wrapper that widens a schema's output: `optional` (adds
  `undefined`), `nullable` (adds `null`) and, in the algebra, `readonly`.
  Its `inner` is the schema it wraps, and reading an annotation looks
  through it.

## Algebra

- **Algebra**: the operations that make a schema from schemas, reached in
  main through `.with`: `or`, `brand` and `readonly`. There is no `and`: a
  spread of shapes, an option or a `filter` covers each of its uses.
- **Or** (`or`): accepts what either of two schemas accepts, trying the left
  one first.
- **Brand** (`brand`, `Branded<T, B>`): marks a schema's output with a
  type-only brand, so only a value parsed by that schema has the branded
  type. At runtime the value is unchanged.
- **Readonly** (`readonly`): freezes a shallow copy of a schema's output and
  types it `readonly`.
- **Reshaper**: a function from a shape to a shape: `pick`, `omit`, `partial`
  (every key optional) and `required` (every key required).

## Self-description

- **Node** (`SchemaNode`, `nodeOf`, from `@sekhmet/schema/node`): what a
  schema is, as data: `LeafNode` with a primitive's type and options,
  `ObjectNode`, `ArrayNode`, `TransformNode` naming its step, and so on.
  Every kind ends in `Node`, and has a constructor of its name, an
  `is…Node` predicate, an accessor of its name in camelCase
  (`objectNode`) and unwraps. No node holds a callback. `children` lists the
  schemas a node is built from.
- **Opaque node** (`OpaqueNode`): the node of a schema with nothing to
  describe, such as one built from a bare parser.
- **Custom node** (`CustomNode`, `custom`, `nodeKind`, `customData`): a node of a kind
  defined outside the package, carrying typed data only that kind can read.
- **Annotation** (`Annotation`, `annotationKey`, `annotate`, `annotation`):
  typed data a schema carries for tools, under a key such as the built-in
  `title` and `description` or one of your own. It lives in the schema, not
  a registry, and an operation that makes a new schema starts without it.
- **View** (`ViewOf`, `viewed`): the typed properties a composite, modifier
  or transform exposes for the schemas it was built from (`.shape`,
  `.item`, `.inner`, …), the same references its node holds. A view can't
  use the main `Schema`'s member names as keys.

## Standard Schema

- **Standard Schema**: the [common interface](https://standardschema.dev)
  that Zod, Valibot, ArkType and many tools share, whose input is `unknown`
  and whose issues are messages.
- **To standard** (`toStandard({ schema, panics })`): wraps a schema as a
  Standard Schema, with the panic runtime it parses under.
- **From standard** (`fromStandard`): wraps a Standard Schema as a schema
  whose error is `Issues` of the standard issues themselves, each at its
  path. Its `validate` is foreign code, so a throw settles the parse as
  `Panicked`.

## Panics

The panics the package throws, each for a mistake in the code that calls it,
never for bad input. Each is a [`Panic`](../../../docs/glossary.md#panic)
named after its cause: an issue from `@sekhmet/issue` (not a
[schema issue](#issues)) with the code, message and value below. The
panic's own message says what went wrong in context, such as the divisor
given; the issue's message names no runtime value.

- **Uncopyable subclass** (`schema/UncopyableSubclass`, "annotate can't copy
  a subclass with prototype members."): `annotate` was given a schema of a
  subclass that adds prototype members, which its copy would lack. The value
  is `{ members }`, the members' keys.
- **Subclass view** (`schema/SubclassView`, "Schema.fromMiniView needs a mini
  or main Schema, not an instance of a subclass."): main's
  `Schema.fromMiniView` was given an instance of a subclass, whose behaviour
  the copy would lose. The value is `{ schema }`, the instance.
- **Async guard** (`schema/AsyncGuard`, "A type guard's schema parsed
  asynchronously."): a guard was used with a schema that parses
  asynchronously. The value is `{ schema }`, the guard's schema.
- **Invalid view key** (`schema/InvalidViewKey`, "A view's key is a symbol or
  a reserved name."): `viewed` was given a key a view can't have. The value
  is `{ key }`.
- **Missing to issue** (`schema/MissingToIssue`, "An error that isn't a
  SchemaIssue needs a toIssue option."): `toStandard` met an error that isn't
  a `SchemaIssue`, with no `toIssue` to convert it. The value is `{ error }`.
- **Invalid divisor** (`schema/InvalidDivisor`, "multipleOf needs a positive
  divisor; a number divisor must also be finite."): `multipleOf` was given a divisor that isn't positive, or
  for a `number` isn't finite, or isn't a number or bigint at all. The value
  is `{ divisor }`.
- **Ambiguous words** (`schema/AmbiguousWords`, "A stringbool word is both
  truthy and falsy."): `stringbool` was given a word in both lists. The value
  is `{ words }`, the words in both, as they are compared: trimmed and
  lowercased.
- **Invalid word** (`schema/InvalidWord`, "A stringbool word must be a
  string."): `stringbool` was given a word that isn't a string, which only
  code past the types can pass. The value is `{ word }`.

Unwrapping the wrong variant of one of the package's enums (`expect…` and
`unwrap…` on a `SchemaIssue`, a `SchemaNode` or a `ParseSyncError`) panics as
any enum's unwrap does: `Panic (enum/UnexpectedVariant)`, with the caller's
message, and an issue whose value is `{ expected, actual, cause? }`: the kind
expected, the enum, and the payload it held.
