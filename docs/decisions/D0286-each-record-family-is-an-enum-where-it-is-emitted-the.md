---
id: D286
title: Each record family is an enum where it is emitted; the envelope is plain data around it
status: accepted
date: 2026-12-14
decision-makers: []
scope: thoth
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["thoth T6"]
---

# D286: Each record family is an enum where it is emitted; the envelope is plain data around it

_Built 2026-12-13 (#356, phase 1), settling T2's open part; confirmed by the owner (2026-12-14, #373)._

- **A family's enum lives in the package that builds it.** nun's records
  are `NunRecord`, in nun (`@sekhmet/nun/trace-record`), since nun's
  kernel builds them and thoth must not sit below nun (nun R31). thoth's
  own are `ThothRecord` (`@sekhmet/thoth/record`): `Mark({ label })`,
  which `trace.mark` writes, and `End({ of, aborted })`, which closes a
  span. atum's will be `AtumRecord`, in atum (phase 4). Each is a main/mini
  feature with a generated main, its variants carrying one plain,
  readonly record each (optional fields left out, never `undefined`).
- **`toJSON` is a method on the mini class,** so a record of either form
  serializes as its kind beside its fields (`{ kind: "Sent", node: 1,
  signal: "Next" }`). It is the one method an enum class carries itself:
  `JSON.stringify` looks for a `toJSON` member, and a free function
  wouldn't make a mini record serializable. gen-main leaves it alone, and
  main inherits it.
- **The envelope is a frozen plain object, not an enum:** a `TraceEvent`
  is `{ id, phase, parent?, causes, record }`, with `record` the enum.
  `phase` (`"instant" | "begin" | "end"`) is a field, like nun's
  `Closed({ by })`, so a filter on it needs no import, and a span's end is
  an event of phase `"end"` whose record is `End({ of, aborted })`.
  `JSON.stringify` writes the envelope's fields and the record's
  `toJSON`, so a whole trace round-trips through JSON with no code of its
  own. The design's `time?` waits for phase 7.
  Rejected: an envelope enum (`Instant | Begin | End`, each carrying the
  ids and a record), which spells the phase twice (in the variant and,
  for an end, in its record), and makes every read of `id` a `match`.
- **The trace hands out main records.** The tracer takes mini
  `NunRecord`s, as nun's kernel builds them, and the recorder converts
  each once, as it records it (`NunRecord.fromMini`), so `trace.events()`
  holds main values only (the patterns skill, "What a package hands out").

