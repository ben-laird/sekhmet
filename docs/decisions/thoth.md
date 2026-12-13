# Thoth design

> The decision record for `@sekhmet/thoth`, kept as project history. The
> user docs are the package's [README](../../packages/thoth/README.md) and
> its [`docs/`](../../packages/thoth/docs/) pages. The package is an
> unpublished prototype (`"publish": false`) while
> [#356](https://github.com/ben-laird/sekhmet/issues/356) settles it.

The design (2026-12-13) asked how to see what a nun graph, and later an
atum realm, did: what happened in what order, why something ran, what the
graph looks like now, and what went wrong. The owner fixed its frame (a
trace as data, an opt-in tracer passed in that costs nothing when absent, a
new package, no module-level state, and #344's rule of representations,
never access) and decided four of its questions the same day; the rest are
built as the design recommended and listed in T5 for the owner to confirm.
Decisions are numbered in the order they were made; a later one that
replaces an earlier one marks it _superseded_ and links its successor.

## T1. A package of its own: `@sekhmet/thoth`

_Decided by the owner on 2026-12-13 (#356, design question 9)._

- **The name:** Thoth, the god of writing and record-keeping, Seshat's
  counterpart. The alternatives were `wadjet` (the watching eye) and
  `anubis` (the judge).
- **A prototype:** `"publish": false`, depending on `@sekhmet/nun`, and on
  `@sekhmet/atum` once atum emits events (phase 4).
- **No module-level mutable state:** a recorder's log, span stack and ids
  live in the value `tracing()` returns. Its `src` is in readiness's
  `STATELESS_ROOTS`, beside nun's and atum's.
- **nun and atum only call; they never hold the log.** They define the
  protocol they call (nun's `Tracer`, in `@sekhmet/nun/trace`), and thoth
  implements it. No package below nun is needed.

## T2. Trace records are repo enums

_Decided by the owner on 2026-12-13 (#356, design question 1)._ The
design recommended plain `{ kind, … }` objects, as an exception to
patterns.md's enum rule. The owner chose enums: each record family is an
enum structured like `Option` and `Result` (an exported `…Variants` type,
a mini class, a constructor per variant, predicates, accessors and the
unwrap set, and a main generated with `construct: "variant"`), with a
`toJSON`, so the trace stays serializable.

Where each family lives, and how the envelope composes with it, is
recorded in T6 once phase 1 builds it.

## T3. Two tiers of access

_Decided by the owner on 2026-12-13 (#356, design question 10; #357)._

- **The ordinary API never grants access.** Nothing a tracer is handed,
  and nothing reachable from a trace event or the trace's read side, is a
  node, view, subscription, observer, transaction or internal key. The
  protocol's arguments are plain data, ids and graph handles (which are
  representations, nun R27).
- **`getStructParams` and symbol keys are a documented break-glass,** like
  Rust's `unsafe`: a receiver's params hold its tracer under an internal
  symbol key, which a caller can reach that way, and the docs say so.
- **Inspection outputs have no break-glass at all.** A trace event, and
  everything reachable from one, is plain data and enums of plain data; a
  handle stays nun's frozen object of closures.
- **The tracer goes into nun's nodes under an internal key,** passed
  through `channel({ tracer })` and inherited by operators.

## T4. The phases

_Decided by the owner on 2026-12-13 (#356)._ The design's plan is built in
order, each phase its own commit, shown by a test:

0. The scaffold and this record.
1. nun's protocol and the recorder: a send through `map` traces
   `Sent → Delivery → Sent → Delivery`, each delivery naming its send.
2. Delivery to consumers when the graph is quiet: `trace.receiver()`.
3. The topology (#344's deferred option C as trace records): `Opened`,
   `Linked`, `Unlinked` and `Finished`; `graph(events)` and
   `trace.idOf(handle)`.

Later runs: atum's protocol (phase 4), transactions and failures with
seshat's rollback reason (phase 5), the detectors (phase 6), and values and
time (phase 7).

## T5. Built as the design recommended, for the owner to confirm

_Built 2026-12-13 (#356)._ The owner asked for these to be built as the
design recommends and flagged here:

- **Causes:** `parent` from a span stack, plus explicit `causes` where
  pushing and nesting differ (design question 2).
- **Delivery to consumers:** buffered, and drained when the graph is quiet,
  through an untraced nun receiver (question 3).
- **Values:** opt-in through `tracing({ values })` (question 4; phase 7).
- **Ids:** dense numbers per recorder, in timeline order (question 6).
- **Halves:** `tracing({ panics })` returns `{ tracer, trace }`, as
  `channel` does (question 7).
- **Several recorders:** an operator inherits its primary source's tracer,
  the same rule as its `panics` (question 8).
- **Timers are roots** for now: a timer firing has no cause (question 12).
- **The log is unbounded**, with `keep?` for a ring buffer (question 13).
