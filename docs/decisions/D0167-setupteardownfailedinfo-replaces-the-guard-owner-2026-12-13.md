---
id: D167
title: '`setupTeardownFailedInfo` replaces the guard (owner, 2026-12-13, #346)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: lifetime
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["lifetime#6"]
---

# D167: `setupTeardownFailedInfo` replaces the guard (owner, 2026-12-13, #346)

`isSetupTeardownPanic` is replaced by `setupTeardownFailedInfo(thrown:
unknown): Option<SetupTeardownFailedInfo>`, named after the issue's code,
returning the main `Option` (the resource feature has no main/mini split). It
recognizes the panic exactly as the guard did (decision 4) and returns `Some`
of the issue's value, or `None`, and never throws. The guard is removed, with
no alias. The rule and its reasons are [panic decision 9](D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md).
