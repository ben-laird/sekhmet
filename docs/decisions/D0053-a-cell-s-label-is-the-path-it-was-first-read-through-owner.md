---
id: D53
title: 'A cell''s label is the path it was first read through (owner, confirmed 2026-12-14, #373)'
status: accepted
date: 2026-12-14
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
aliases: ["atum S8"]
---

# D53: A cell's label is the path it was first read through (owner, confirmed 2026-12-14, #373)

Built as recommended (OQ-8). In a store made with a `label`, each cell's
nun channel is labeled with the store's label and the path its node was
first read through: `shop.cart.items[2].qty`, the keys cell
`shop.cart.{keys}`, an array's `shop.cart.items.length`, and a presence
cell (S20) `shop.user.email{in}`. Lineage can move
a node, so the label says where it was first read, not where it is now.
A store with no label leaves its cells unlabeled, as `signal` does.

