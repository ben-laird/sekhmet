---
id: D301
title: '`WorkflowPanic` is removed (2026-12-03, #164)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: workflow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["workflow#3"]
---

# D301: `WorkflowPanic` is removed (2026-12-03, #164)

`WorkflowPanic` and its `kindOf` served only the guards' brand. With the
guards reading codes and the panics built by `raiseToPanic`, nothing used
them, so they are gone (pre-1.0, no shim). They were internal: no export path
reached them. The workflow panic is now a plain `Panic` (of whichever copy of
`@sekhmet/primordials` built it), and the code is its only mark.

