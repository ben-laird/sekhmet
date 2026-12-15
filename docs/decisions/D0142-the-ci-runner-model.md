---
id: D142
title: The CI-runner model
status: accepted
date: 2026-11-18
decision-makers: []
scope: job
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["job#1"]
---

# D142: The CI-runner model

A job is a named, observable unit of work, and jobs form a dependency graph
through `needs`. Turning one large function into small interleaving steps is
ruled out: `@sekhmet/effect`'s fibers and scheduler already do that.

