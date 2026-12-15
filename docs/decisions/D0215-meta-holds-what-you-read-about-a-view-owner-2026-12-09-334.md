---
id: D215
title: '`meta` holds what you read about a view (owner, 2026-12-09, #334; amends R13)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D210]
amended_by: []
tags: []
aliases: ["nun R18"]
---

# D215: `meta` holds what you read about a view (owner, 2026-12-09, #334; amends R13)

R13 put `observers()` and `presence()` on every view and sink, beside what
acts on the stream (`send`, `subscribe`, `close`). Reading who's listening
is not using the stream, and more introspection is coming (a debug label,
stats), so:

- **`meta` holds what you read about a view, never what you do to it.** A
  main `Sender`, a main `Receiver` and a main operator's sink each have a
  readonly `meta`, set once as the view is built, so reading it allocates
  nothing. Its one member for now is `audience()`, the view's main
  `Audience`, `{ observers(), presence() }`, whose presence stream is a
  main receiver of main `Presence`s; each view builds it once, so every
  call hands out the same one. `lifetime()`, `subscribe`, `close` and
  `values` act on the stream, so they stay on the view.
- **`observers()` and `presence()` leave the views**, mini and main, with
  no aliases (pre-1.0, unpublished). Mini's free `observers` and
  `presence` go too.
- **Mini stays flat:** `audience(view)` (`@sekhmet/nun/receiver/mini`)
  takes a receiver, a sender or an operator's sink and returns its mini
  `Audience`. Mini is free functions for tree-shaking, so there is nothing
  to nest. It lives in `receiver/mini` because that is where the census
  is: a receiver's audience is built from its node's count, which only
  `receiver/mini` reaches (D9, R9), and mini's `channel` there builds the
  sender over it. A view's audience is keyed by an internal symbol
  (`AUDIENCE`, beside `OBSERVE`, `CENSUS` and `CLOSED`) that no public path
  exports, so `audience` is the one way in (D9's rule: the key hides, it
  doesn't seal; _superseded by R32: every view's audience is in its sealed
  box_). A sender holds its audience under that key too, set
  non-enumerable in its constructor and typed by an interface merged into
  the class, as `Struct`'s params are (`isolatedDeclarations` forbids a
  computed class key); a sink holds it as a field. A receiver's and a
  sink's mini audience is mini on a main view too; a sender's is the one
  it was built with, so a main sender's is main.
- **Forwarding into a self-built `Sender`** is `audience:
  inner.meta.audience()` (main) or `audience: audience(inner)` (mini); its
  `audience` option keeps its `Audience` type.
- The main `Receiver` is generated, so its `meta` comes through gen-main's
  `fields` option: `readonly meta: Meta = receiverMeta(this);`, built from
  the hand-written `receiver/main/meta.ts`. The main `Sender` and the main
  operator's sink set theirs by hand.
- The rule is in `.claude/skills/patterns/reference.md` ("A view's `meta`: what you read,
  not what you do"), so it reaches agents.

