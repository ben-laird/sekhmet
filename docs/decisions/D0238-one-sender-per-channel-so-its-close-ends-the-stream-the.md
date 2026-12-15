---
id: D238
title: 'One sender per channel, so its close ends the stream; the receiver lives on'
status: accepted
date: 2026-12-08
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
aliases: ["nun P5"]
---

# D238: One sender per channel, so its close ends the stream; the receiver lives on

_Confirmed by the owner (2026-12-14, #373)._

`channel()` makes one sender, so after it closes the node can never take
another value: `Closed({ by: "sender" })` is a terminal, and nothing follows
it. The receiver's _lifetime_ is untouched (decision 13 and the June rule
that "nothing should happen" when a receiver's last connection closes): it
stays alive until closed. A subscriber that arrives after the terminal hears
it at once, so a late `for await` ends instead of hanging.

