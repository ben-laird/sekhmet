---
id: D231
title: 'A view''s intrinsics are sealed, not hidden (owner, 2026-12-13, #357)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun R32"]
---

# D231: A view's intrinsics are sealed, not hidden (owner, 2026-12-13, #357)

D9 kept a receiver's way to its node, its census, audience, closer and
tracer under symbols no public path exported, and said so: the keys hid,
they didn't seal. #357's design found what that cost. Reflection on
`getStructParams(receiver)` found `OBSERVE`; calling it with a fake
`into` made the kernel run `into.addSource(this)`, handing over the `Nun`
with its public `deliver`, so a receiver's holder could send on its
channel (F1, against P8). And nun passed `GRAPH_KEY` to functions it read
off values the caller supplied (a census in spread params, a sink's
`[PLACE]`), so a substituted value captured the key that opened every
node's place (F2, against R27). The owner decided the three-tier model
(primordials decision 3, `.claude/skills/patterns/reference.md`, "Access tiers"), and this
is nun's phase 1 of it.

- **One box per view, from a sealer the package keeps** (owner). The
  internal module `src/kernel/seal.ts`, which the export map doesn't list,
  makes one `sealer()` (`@sekhmet/primordials/seal`) per kind of view: a
  receiver's, a sender's and an operator's sink's. Each view holds one box
  under the registered `sealed` key, and in it its kernel: a receiver's
  way to observe its node, census, audience, lifetime, panic runtime,
  closer and tracer; a sender's way to send, audience and panic runtime; a
  sink's audience and its output's place. Every hidden symbol key is gone
  (`OBSERVE`, `CENSUS`, `AUDIENCE`, `PLACE`, `PANICS`, `CLOSED`, `TRACER`,
  and `operate`'s `STARTED`, now a plain `started` hook that the public
  `operator` strips from a user's handlers).
- **A box opens for its own view alone.** Each box holds its view beside
  its kernel, and opening checks it: spread params or a spread sink (the
  real box on another object), and a Proxy of a real view (which passes
  the box through), are refused like a forgery.
- **Every entry point opens the view first** (owner). `subscribe`, `close`,
  `lifetime`, `values`, `operate` (so every combinator and `operator`),
  `follow` (`merge`'s arms and the flattens' inners), `graphNode`,
  `audience`, `meta`, `Receiver.fromMini`, `preprocess`, `filter` and
  `fanOut` (its targets too) unseal before anything else, and never call
  a function read off the view they were given. They do call functions
  the caller passed in for nun to call (observers, mappings, an
  operator's `start`, a tracer, and the panic runtime), and what nun
  hands those is bounded by the next bullets. A
  value nun didn't build panics with **`nun/ForeignView`**, whose
  `ForeignViewInfo` holds the kinds of view the entry point takes
  (`accepts`) and the `typeof` of what it got; the message reads nothing
  else off the value. A forged arm or inner fails its operator like any
  throw in its code: the output ends `Panicked` with that panic.
- **A receiver is built only from params nun made.** Its params are one
  box, `ReceiverParams<T, R>` (exported; its slot's type names the
  kernel, which stays unexported, as below). Its constructor takes params only `receiverParams` makes and
  replaces them with a fresh, frozen box for that receiver, under a struct
  key it makes read-only, so neither its own spread params nor another
  receiver's build one, and no holder rebinds a shared receiver.
  `Receiver.fromMini` builds its main view from the mini receiver's
  kernel, with `observe` wrapped and `closed` converted, as R19 did with
  its params.
- **A planted setter never hears a receiver's seeds** (2026-12-13).
  `Struct`'s constructor assigns its params (`this[struct] = params`), so
  a setter planted on `Object.prototype` for the struct key heard every
  receiver's seeds, and `new Receiver(seeds)` built a second receiver
  over the same node. Struct params are tier 2 by design, and giving
  `Struct` a `defineProperty` cost every struct 32 times as much to build
  (4.8 to 156 ns), which enums can't pay, so this is nun's own fix:
  `Receiver`'s constructor hands `super` a frozen placeholder holding a
  box of nothing that no code opens (`RECEIVER_PLACEHOLDER`, internal),
  and `installReceiver` then defines the real slot, which no setter
  hears. Every receiver goes through that constructor, both forms and
  every kind nun builds (channels, operator outputs, presence streams,
  main views). `packages/nun/tests/sealed-views.test.ts` pins it (it
  failed before), and building receivers costs what it did: 500 channels
  and 500 `map` outputs measured 236-244 iterations a second before and
  232-247 after, interleaved runs on the same machine (`deno bench`, not
  checked in).
- **A sender seals at construction.** Its constructor stays public (R9): a
  sender over your own `deliver` grants nothing, and its kernel holds only
  what it was given, and the way to end its own lifetime. A derived
  sender sends through its source's kernel and closes itself through its
  own. Main's `fanOut` opens every target first, then sends to a main
  target through that sender's own private `deliver`, which hands back a
  main `Result` of a main `Ending` as it is, with no conversion; only a
  mini target (passed past the types) goes through its kernel's `send`,
  its result converted to main. The first cut sent every target through
  the kernel and converted twice, three to four objects a send per
  target: 1,000 sends to two targets measured 375-386 iterations a second
  then and 437-446 now, interleaved runs on the same machine
  (`deno bench`, channels and subscriptions included, not checked in).
- **The senders nun builds are frozen,** and so is a main sender's
  `meta` (2026-12-13). A derived sender used to close itself with
  `view.close()`, read off a view any holder could write, so one holder's
  `derived.close = evil` was called by nun (with `this` the view), the
  real close never happened, and every holder's next send panicked with
  `enum/UnexpectedVariant`; this predated the seal. Now a derived sender
  closes through its kernel, and `channel`, `preprocess`, `filter` and
  `fanOut` hand out frozen senders, so there is nothing to plant. A
  sender you build with the public constructor is yours, and stays
  unfrozen, so a subclass can still add fields.
  `packages/nun/tests/sealed-views.test.ts` pins it (it failed before).
- **A sink is frozen,** both forms, with its box in its `sealed` slot.
- **The kernel hands out closures, never itself** (owner; the patterns skill,
  rule 4). A node hands the node it feeds a frozen `Feed` of closures,
  built once, not `this`, and operators link with that feed, so nothing
  that reaches a feed can deliver, observe or read the tracer. Audiences,
  censuses and `meta` objects are frozen too.
- **A caller's panic runtime gets nothing it can reuse** (owner,
  2026-12-13). The runtime is the caller's own, and nun runs its own work
  under it: each delivery to an observer, an operator's handlers and
  `start`, a sender's callbacks and each tracer call. The first cut handed
  `catchUnwind` those closures as they were, so a wrapper runtime that
  kept them replayed a delivery (a filter's subscriber heard one send six
  times), read a built-in `map`'s handlers from what `start`'s closure
  returned and injected a signal through them, and ran `start` again. Now
  every site goes through one internal helper, `isolated` (with
  `isolatedValue` for work whose result nun needs, in
  `src/kernel/isolated.ts`): the closure it hands the boundary is spent
  after its first call and returns `undefined`, and a result is written
  to a local on nun's side, so a kept closure runs nothing and reveals
  nothing. A boundary that settles `Ok` without the work returning (one
  that swallows a throw, say) leaves a **`nun/BoundarySkippedWork`**
  panic in place of a result, since nun can't go on as if the work ran
  (a new issue code, confirmed by the owner, 2026-12-13). The runtime's own
  `Vow` and `Outcome` are still trusted as it hands them back; making
  `PanicBoundary` itself tier 3 in `@sekhmet/panic` is a follow-up
  (#357). The cost is two flags in the closure each site already
  allocated: 1,000 sends through a `map`, channel and subscription
  included, measured 494-500 iterations a second before and 500-507
  after, interleaved runs on the same machine (`deno bench`, not checked
  in). `packages/nun/tests/hostile-runtime.test.ts` pins it (each test
  failed before: the replay, the handler read, `start` run again, and a
  derived sender's callback replayed), and a second walk in
  `src/kernel/seal.test.ts` starts from every function a recording
  runtime was handed and reaches none of nun's intrinsics.
- **Where nun still reads a caller's value.** `snapshot` walks the
  handles it is given by calling their `sources()`, `listeners()` and
  `ended()` and reading their `label`: functions read off a caller's
  value, called with no arguments, so
  nothing of nun's goes out through them, and what they return is copied
  into plain data. And a revoked Proxy of a view throws the engine's own
  `TypeError` when an entry point opens it, before nun can raise
  `nun/ForeignView`; either way nothing on it runs.
- **`GRAPH_KEY` and `nun/ForgedGraphKey` are retired** (owner, the
  design's decision 12a). Nothing outside a kernel reaches a place, so a
  second key guards nothing; per R27's rule, nothing a user holds opens a
  place, and the cache behind a handle stays nun's.
- **The tracer stays a kernel field** for now (phase 2 moves it, with
  thoth's records): it is no longer reachable from a receiver, which
  retires R31's "documented break-glass".
- **Proof.** `packages/nun/tests/sealed-views.test.ts` pins F1 and F2 (both
  failed before the seal: F1's fake `into` was handed the `Nun`, F2's
  probes captured `Symbol(nun.graphKey)` three times), hands every public
  entry point three forgeries of each kind of view (a probe under the
  reflected key, a spread, a Proxy), and checks that each panics with
  `nun/ForeignView` and no probe runs. `src/kernel/seal.test.ts` walks
  (`tests/support/reach.ts`) from every public view, sink, graph handle,
  audience and `meta`, traced and not, in both forms, and reaches no `Nun`,
  no kernel or part of one, no seal function and no tracer.
- **The cost.** A box is sealed once per view, and opened once per
  `subscribe` or operator build; sends run through closures the kernel
  already holds. 1,000 sends through a `map` measured 983-989 µs before and
  970-989 µs after, within run-to-run noise, on the same machine
  (`deno bench`, three runs each, not checked in).

Confirmed by the owner (2026-12-13):

- **One issue for every kind of view, `nun/ForeignView`**, its
  `accepts` naming the kinds, rather than `nun/ForeignReceiver`,
  `nun/ForeignSender` and `nun/ForeignSink`. `graphNode` and `audience`
  take several kinds, so a per-kind code would have to pick one for a
  value that is none of them; "view" is the glossary's word for all three.
- **`getStructParams(receiver)` shows only the sealed box,** one key,
  `[sealed]`, holding a frozen, empty-looking box.
- **`Receiver.fromMini` checks nothing.** Its generated `instanceof`
  shortcut returns a main-looking forgery as it is; the forgery panics
  with `nun/ForeignView` at its first use, and nothing on it runs.
- **Main's `fanOut` goes through the senders' internals,** opening every
  target first: a main target's private `deliver`, a mini one's kernel.
- **`merge`'s `STARTED` became the internal `started` option** of
  `operate`'s handlers, which the public `operator` strips from a user's
  handlers.
- **`nun/BoundarySkippedWork`**, the new issue a panic runtime leaves
  when it settles `Ok` without running nun's work to its end (see "A
  caller's panic runtime gets nothing it can reuse" above).
- **A receiver's struct slot is read-only.** Struct params are tier 2,
  readable and writable by any code; a receiver's are a box, and rule 8
  (a slot that holds a box can't be written) extends to the struct key
  that holds them, so a holder can't swap a shared receiver's params for
  another receiver's. This is the same choice as `getStructParams(receiver)`
  showing only the sealed box.

Done since (2026-12-13):

- **No type assertion is left in nun.** `@sekhmet/primordials/seal` now
  types its box (`Sealed<out T>`, `seal: <U extends F>(value: U) =>
  Sealed<U>`, `unseal: <U extends F>(box: Sealed<U>) => U | undefined`,
  #361), so each view's slot names what its box holds and opens to it
  with no cast: a receiver's struct params are
  `Sealed<Held<ReceiverKernel<T, R>> | undefined>` (the `undefined` is
  the placeholder's box), redeclared read-only on `Receiver` so it stays
  covariant; a sender's slot is `Sealed<Held<SenderKernel<T>>>`,
  contravariant as `Sender<in T>` is; a sink's is
  `Sealed<Held<SinkKernel>>`. `receiverKernelOf` and `senderKernelOf`
  are gone. `graphNode` and `audience`, which take several kinds of view,
  route by class (`instanceof Receiver`, `instanceof Sender`) before
  opening a box; the class check only picks which box to try, and the
  open box is the proof, so a forgery still raises `nun/ForeignView`.
- **Doc lint skips a sealed slot's kernel** (owner, 2026-12-13). Naming
  the kernel in the slot's type makes `deno doc --lint` report each one
  (`Held`, `ReceiverKernel`, `SenderKernel`, `SinkKernel`) as a
  `private-type-ref`. Those kernels are tier 3 by design, so readiness's
  doc-lint check skips a `private-type-ref` from a sealed slot's own
  line, a member keyed `[sealed]` whose type is a `Sealed<…>`, and flags a
  private type named anywhere else (`.claude/skills/patterns/reference.md`, "Access
  tiers", rule 8; CONTRIBUTING.md). No allowlist entry was added.

