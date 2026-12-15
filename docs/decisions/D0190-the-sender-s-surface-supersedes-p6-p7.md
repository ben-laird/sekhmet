---
id: D190
title: 'The sender''s surface (supersedes P6, P7)'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: [D239, D240]
superseded_by: []
amends: []
amended_by: [D213]
tags: []
aliases: ["nun D3"]
---

# D190: The sender's surface (supersedes P6, P7)

`done()` ends the stream (`Ended(Ok(Done()))`) and keeps the sender's
lifetime; `close()` severs it (`Closed({ by: "sender" })`) and ends the
lifetime. `send` and `done` return `Result<void, Closing>`; `close` returns
nothing. _Amended by R16 (2026-12-09): they return `Result<void, Ending>`._

