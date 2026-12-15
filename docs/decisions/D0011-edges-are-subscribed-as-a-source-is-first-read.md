---
id: D11
title: Edges are subscribed as a source is first read
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P1"]
---

# D11: Edges are subscribed as a source is first read

Confirmed by the owner (2026-12-14, #373).

The design subscribes new sources after a compute. atum subscribes each new
source the moment it is first read, and closes the sources a run no longer
read after it returns. Subscribing after the compute would miss an effect's
own write to a signal it read earlier in the same run: the mark would go
nowhere, and the effect wouldn't converge. Subscribe-before-close still
holds, so a kept source never drops to zero observers.

