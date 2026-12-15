---
id: D226
title: 'The event graph is readable: one handle per node, a representation, never a way in (owner, 2026-12-13, #344)'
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
aliases: ["nun R27"]
---

# D226: The event graph is readable: one handle per node, a representation, never a way in (owner, 2026-12-13, #344)

A node was opaque: an `Entry` was `{ observer, detached }`, so a node
couldn't tell an operator reading it from a subscription, and no node knew
what it read. Devtools couldn't draw the graph, a test couldn't show that
closing a chain left nothing listening, and atum kept a map of its own for
everything (see its O9).

- **The kernel records links.** An `Entry` gains `into`, the node its
  observer feeds (an operator's output), or `undefined` for a plain
  subscription; a node gains its sources, recorded as such an entry
  attaches and dropped as it detaches. A node with one source keeps it in
  a field, so a `map` allocates no array. Operators pass `into` when they
  attach (`operate.ts`); `subscribe` passes none. One field per `Entry` and
  four per node for the graph (two for sources, the place, which holds
  both handles' caches and is built only when asked, and the label, R29),
  so a program that never looks pays nothing on the hot path.
- **A read-only `GraphNode` handle per node** (owner, question 1):
  `sources()`, `listeners()` and `ended()`, each read as it is now; labels
  follow in R29. Mini's `graphNode(view)` (`@sekhmet/nun/receiver/mini`,
  beside `audience`) and main's `view.meta.node()` hand it out, on a
  receiver and an operator's sink (a sender has none since 2026-12-13,
  below). No live topology stream
  (deferred until a devtools consumer needs one).
- **`sources()` and `listeners()`** (owner, question 2). A listener is a
  `Listener`, an enum structured like `Option`: `Operator({ node })`,
  carrying the handle of the node the operator feeds, or `Subscriber()`.
  It is its own main/mini feature, `@sekhmet/nun/listener`, with a
  generated main, since an enum is never flat. _Amended 2026-12-13 (a
  handle per form, below):_ `Listener<N>` is generic in the handle its
  `Operator` carries, and `@sekhmet/nun/graph` is a hand-written main/mini
  feature: `@sekhmet/nun/graph/mini` holds mini `GraphNode`,
  `snapshot` and re-exports mini `Listener`; `@sekhmet/nun/graph` holds
  main `GraphNode`, re-exports `snapshot` and main `Listener`.
  `listeners().length` is always the audience's `observers()`: both count
  the node's entries.
- **A representation, never a way in** (owner, 2026-12-13): "You should not
  be able to gain direct access to other nodes/channels through the graph,
  but rather _representations_ of those nodes, like labels." Nothing
  reachable from a handle, by any route, is a node, a receiver, a sender,
  a subscription, an operator's sink, an observer, or one of nun's
  internal keys. So the handle is a frozen plain object whose members are
  closures returning plain data or other handles: not a `Struct` (whose
  params `getStructParams` reads), and nothing on a symbol-keyed or
  non-enumerable property. A `Listener`'s payload carries a handle, never
  a node or an observer. Tests walk a handle's own properties and
  everything its members return, and show that a handle from `sources()`
  gives no way to subscribe to, send to or close its node.
- **The kernel's side is a `Place`**, internal: closures over the node,
  built once, through which the handle reads it. _Amended 2026-12-13
  (no node on a sender, below):_ a receiver reaches it through its
  census, in its params, and an operator's sink under an unexported key
  (`PLACE`); an audience no longer carries it. _Superseded by R32
  (2026-12-13, #357): the `PLACE` key is retired, and a place sits in a
  receiver's or a sink's sealed kernel, which no value a user holds
  opens._ The owner had confirmed
  that only nun builds an `Audience`, since a sender found its node
  through it. With no node on any sender, that no longer needs to hold:
  an audience is a count and a presence stream, and nothing reads a
  node through one, so a hand-built `Audience` would grant nothing. nun
  still builds every audience it hands out; the type stays as it is.
- **The place opens only for nun's key** (fixed 2026-12-13, review of
  #344; _superseded by R32 the same day, #357_: substituting a census or a
  sink captured the key (F2), so the key and `nun/ForgedGraphKey` are
  retired, and a place sits in a view's sealed kernel, which no value a
  user holds opens). The place cached the node's handle, and an audience's `[PLACE]`
  and a receiver's census handed it to anyone who called them, so a
  caller could replace the handle every view hands out. Every way to a
  place (now a receiver's census and an operator's sink's `[PLACE]`)
  takes `GRAPH_KEY`, a symbol nun's own code passes as an argument and no
  value holds, so no route from a value a user holds reaches it; any
  other key panics with `nun/ForgedGraphKey`. A test pokes every member
  reachable from an audience, a main view's `meta`, an operator's sink
  and a census, by own and symbol keys, and shows none caches or calls a
  builder.

Decided by the owner (2026-12-13), replacing the design's recommendation:

- **A handle per form** (owner, 2026-12-13, replacing "one handle for both
  forms"). One handle shared by both forms made mini's `graphNode` list
  main `Listener`s, the one place mini handed out a main value, and the
  mini graph types depended on main's. Now each node caches up to two
  handles, each built the first time it is asked for: mini's
  `graphNode(view)` hands out the mini handle, whose `listeners()` are mini
  `Listener`s carrying mini handles and whose `sources()` are mini
  handles; main's `meta.node()` hands out the main handle, listing main
  `Listener`s carrying main handles. Identity holds within a form: a main
  receiver, `Receiver.fromMini` and an operator's sink give one main handle, and
  `graphNode` on any view of the node, main views included, gives one mini
  handle. This is main converting at the boundary, as the patterns skill's "What
  a package hands out" asks. A main handle is a mini `GraphNode` too
  (main `Listener` extends mini's), so `snapshot` takes handles of either
  form; the walk stays in each start's form, and handles tell nodes
  apart, so give it one form. The kernel's `Place` holds the two caches,
  so `nun.ts` names both handle types, by type only.
- **No sender has a node** (owner, 2026-12-13, replacing "the write side
  is left out"). A sender used to hand out the node it delivers into, and
  a derived sender (`preprocess`, `filter`, `fanOut`) its origin's. That
  broke `listeners().length === observers()`: a fan-out's audience counts
  every target, and a derived sender that has ended counts nobody. A
  derived sender and a channel's sender are both `Sender<T>`, so the types
  couldn't refuse only the derived one; of the options (a node-less
  supertype for derived senders, an `Option` of a node, or no node on any
  sender) the owner chose the last. Mini's `graphNode` takes a receiver
  or an operator's sink, and a main sender's `meta` is a `Meta` with
  `audience()` alone, while a receiver's and a sink's is a `NodeMeta`,
  which adds `node()`. A channel's node is reached through its receiver.
  So wherever a node is offered, its `listeners()` are as many as the
  view's `observers()`, which a test checks across a graph of channels,
  built-ins and a sink as it changes.

Built as recommended in the design, and confirmed by the owner (2026-12-14, #373):

- **Identity is handle identity** (unchanged). One handle per node and
  form, so two views of a node (a receiver and its `Receiver.fromMini`
  view, an operator's sink and its
  output) hand out the same object; `snapshot` (R30) numbers nodes in walk
  order. No module-level counter.
- **Presence streams are invisible.** A presence stream is linked to the
  node it counts by a watcher, not an entry, so no walk reaches it.
- **No per-node change stream.**

_Reviewed 2026-12-13 (review of #344):_ the choices flagged for the owner
in R27 to R30 stand unchanged, except where marked: the place opens only
for nun's key, a node has a handle per form, and no sender has a node.

