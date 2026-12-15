# Nun design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `nun`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/nun`, kept as project history. The user
> docs are the package's [README](../../packages/nun/README.md).

Status: **Prototype, API settled** (2026-12-08). The package is unpublished
(`"publish": false`).
[#113](https://github.com/ben-laird/sekhmet/issues/113) is the tracker; this
file is the source of truth for the decisions.

`@sekhmet/nun` is synchronous push streams inside one realm. One kernel node,
the _Nun_, holds its observers and delivers to them synchronously, in order,
through a trampoline. Users never see the node; they see narrow views of it.

The record has two kinds of entry. **Owner decisions** are the owner's, with
their dates. **Prototype choices** were made while building v1, where #113
didn't settle the question; each is marked _yours to confirm_ and waits on
the owner.

The owner decisions dated 2026-11-24 were provisional. Those dated
2026-12-08 settle them: each P-entry they replace is marked _Superseded_,
with the decision that replaced it, and the rest stand.

## Owner decisions (June, from the design chat)

Its sketch is the owner's original `nun-example.ts`, archived in
[a comment on #113](https://github.com/ben-laird/sekhmet/issues/113#issuecomment-7707186876).
Quotes are the owner's.

1. **Scope: one realm.** One page, or one Node or Deno process. Islands (as in
   Astro Islands) are the nodes. Serialization and cross-realm transport are
   deferred, so typing stays trivially provable.
2. **Combinators over channel discipline** when the two conflict.
3. **Topology:** separate sender, receiver and channel, with a dynamic
   topology; a static one is a special case of it.
4. **Closing:**
   - `close()` is idempotent.
   - Severing a connection delivers `closed { by }` in-band, and the receiver
     decides whether that's an error or a clean end.
   - Disposing a channel severs everything and releases its buffer.
5. **Signals and status:** the consumer matches the terminals exhaustively
   through the enum framework, and status can be queried at any time as an
   enum.
6. **The receiver is the grouping:** anyone can subscribe, and each
   subscription is a lightweight handle.
7. **One node, many narrow views:** "senders send, receivers receive, and
   that's it". No do-everything EventEmitter.
8. **API shape:** main and mini, with methods on the views rather than
   `pipe()`. Assume the graph could be massive.
9. **Payloads are bare;** an envelope (`seq`, `time`) is layered on in user
   code.
10. **Time and sync:** an RxJS-like scheduler, with synchronous internals so
    data flow and virtual time are deterministic. Consumers at the edge use
    `for await` or a synchronous listener.

## Owner decisions (2026-11-24)

11. **The package is `@sekhmet/nun`.**
12. **`channel()` returns `{ sender, receiver }` only,** following
    `machineWithWriter` and `vowWithResolver`. It never hands out the node or
    a two-faced channel.
13. **Independent lifetimes on `@sekhmet/lifetime`:** each sender, receiver
    and subscription is its own `Lifetime`. Closing a sender delivers
    `closed { by: "sender" }` to its subscribers. Nothing owns anything
    else; adoption may come later.
14. **v1 scope is the sketch's:** the kernel; `Signal` as an enum shaped like
    `Option` (#110); main and mini; `map`, `filter`, `merge`, `debounce`,
    `let`, `stamp` and `unwrap`; a `Scheduler` interface with real and
    virtual schedulers, passed in, with no module-level default; a
    `for await` edge; fan-out that only broadcasts; no buffer config.

The repo rules #109 (packages with no split hand out main values), #110
(every enum is structured like `Option`) and #111 (`Vow` gets a main) apply.

## Owner decisions (2026-12-08)

- [D188](../decisions/D0188-a-stream-ends-with-an-outcome-supersedes-p2-p21.md) (D1): A stream ends with an `Outcome` (supersedes P2, P21)
- [D189](../decisions/D0189-failures-are-values-at-the-source-supersedes-p3.md) (D2): Failures are values at the source (supersedes P3)
- [D190](../decisions/D0190-the-sender-s-surface-supersedes-p6-p7.md) (D3): The sender's surface (supersedes P6, P7)
- [D191](../decisions/D0191-one-status-for-both-kinds-of-panic-confirms-p10.md) (D4): One status for both kinds of panic (confirms P10)
- [D192](../decisions/D0192-the-async-edge-is-values-options-supersedes-p17.md) (D5): The async edge is `values(options)` (supersedes P17)
- [D193](../decisions/D0193-next-is-the-primary-variant.md) (D6): `Next` is the primary variant
- [D194](../decisions/D0194-stamp-returns-a-generic-function-supersedes-p14-s-typing.md) (D7): `stamp` returns a generic function (supersedes P14's typing)
- [D195](../decisions/D0195-merge-and-debounce-end-policies-confirms-p12-p13.md) (D8): `merge` and `debounce` end policies (confirms P12, P13)
- [D196](../decisions/D0196-operator-source-start-builds-every-combinator.md) (F6): `operator({ source, start })` builds every combinator
- [D197](../decisions/D0197-distinct-equals-is-in-v1.md) (F12): `distinct({ equals? })` is in v1
- [D198](../decisions/D0198-only-subscribe-reaches-a-receiver-s-node.md) (D9): Only `subscribe` reaches a receiver's node
- [D199](../decisions/D0199-closing-order-adoption-and-the-async-edge-s-subscription.md) (F8, F9, F10): Closing order, adoption and the async edge's subscription

## After the redesign review (owner, 2026-12-08)

Two independent reviews of the redesign came in, and the owner settled
their open points. The redesign lands as a prototype (`"publish": false`);
a follow-up PR publishes it.

- [D200](../decisions/D0200-a-throwing-start-or-carry-ends-the-output-amends-f6.md) (R1): A throwing `start` or `carry` ends the output (amends F6)
- [D201](../decisions/D0201-carry-stays-amends-f7.md) (R2): `carry` stays (amends F7)
- [D202](../decisions/D0202-merge-s-error-policy-is-onerr-stop-drain-amends-d8.md) (R3): `merge`'s error policy is `onErr: "stop" | "drain"` (amends D8)
- [D203](../decisions/D0203-no-match-on-nun-s-enums-reverses-d1-s-match.md) (R4): No `.match()` on nun's enums (reverses D1's `match`)
- [D204](../decisions/D0204-a-main-receiver-s-ends-are-main-values-109.md) (R7): A main receiver's ends are main values (#109)
- [D205](../decisions/D0205-main-s-own-receiver-modules-are-named-for-their-concepts.md) (R8): Main's own receiver modules are named for their concepts
- [D206](../decisions/D0206-internals-leave-the-public-paths-d9-s-intent.md) (R9): Internals leave the public paths (D9's intent)
- [D207](../decisions/D0207-bugs-the-reviews-found-fixed.md) (R5): Bugs the reviews found (fixed)
- [D208](../decisions/D0208-a-view-s-close-comes-before-its-cleanups-owner-2026-12-09.md) (R11): A view's close comes before its cleanups (owner, 2026-12-09, #313, #314)
- [D209](../decisions/D0209-subscribe-s-observer-is-handed-its-subscription-owner-2026.md) (R12): `subscribe`'s observer is handed its subscription (owner, 2026-12-09, #332)
- [D210](../decisions/D0210-who-s-listening-is-a-separate-opt-in-stream-owner-2026-12-09.md) (R13): Who's listening is a separate, opt-in stream (owner, 2026-12-09, #315)
- [D211](../decisions/D0211-a-subscription-s-ended-dispatches-how-it-finished-owner-2026.md) (R14): A subscription's `ended` dispatches how it finished (owner, 2026-12-09, #324)
- [D212](../decisions/D0212-preventcancel-makes-the-iterator-resumable-owner-2026-12-09.md) (R15): `preventCancel` makes the iterator resumable (owner, 2026-12-09, #320; amends D5)
- [D213](../decisions/D0213-a-refusal-says-how-the-stream-ended-owner-2026-12-09-321.md) (R16): A refusal says how the stream ended (owner, 2026-12-09, #321; amends D3)
- [D214](../decisions/D0214-a-consumer-s-wait-hangs-on-its-producer-s-lifetime-owner.md) (R17): A consumer's wait hangs on its producer's lifetime (owner, 2026-12-09, #331)
- [D215](../decisions/D0215-meta-holds-what-you-read-about-a-view-owner-2026-12-09-334.md) (R18): `meta` holds what you read about a view (owner, 2026-12-09, #334; amends R13)
- [D216](../decisions/D0216-receiver-frommini-hands-out-main-ends-owner-2026-12-09-323.md) (R19): `Receiver.fromMini` hands out main ends (owner, 2026-12-09, #323; amends R7)
- [D217](../decisions/D0217-the-sink-ends-on-its-own-terms-with-end-and-relays-with.md) (R20): The sink ends on its own terms with `end`, and relays with `forward` (owner, 2026-12-09, #318; amends F6)
- [D218](../decisions/D0218-a-changing-set-of-sources-is-a-stream-of-streams-flattened.md) (R21): A changing set of sources is a stream of streams, flattened (owner, 2026-12-09, #319)
- [D219](../decisions/D0219-senders-over-senders-preprocess-filter-and-fanout-owner-2026.md) (R22): Senders over senders: `preprocess`, `filter` and `fanOut` (owner, 2026-12-09, #329)
- [D220](../decisions/D0220-a-virtual-scheduler-steps-by-time-and-settles-async-work.md) (R23): A virtual scheduler steps by time, and settles async work (implementer, confirmed by the owner 2026-12-12, #339; amends P16)
- [D221](../decisions/D0221-a-merge-ends-when-its-primary-arms-end-owner-2026-12-12-340.md) (R24): A merge ends when its primary arms end (owner, 2026-12-12, #340; amends D8, R3)
- [D222](../decisions/D0222-scan-firstwhere-and-batch-implementer-confirmed-by-the-owner.md) (R25): `scan`, `firstWhere` and `batch` (implementer, confirmed by the owner 2026-12-12, #341)
- [D223](../decisions/D0223-no-member-exists-only-for-the-compiler-enum-decision-7.md) (R6): No member exists only for the compiler (enum decision 7)
- [D224](../decisions/D0224-the-root-exports-classes-not-variant-constructors-owner-2026.md) (R10): The root exports classes, not variant constructors (owner, 2026-12-08)
- [D225](../decisions/D0225-nun-delivers-events-a-consistent-combined-value-is-atum-s.md) (R26): nun delivers events; a consistent combined value is atum's (owner, 2026-12-12, #113)
- [D226](../decisions/D0226-the-event-graph-is-readable-one-handle-per-node-a.md) (R27): The event graph is readable: one handle per node, a representation, never a way in (owner, 2026-12-13, #344)
- [D227](../decisions/D0227-nun-s-own-combinators-record-what-they-follow-owner-2026-12.md) (R28): nun's own combinators record what they follow (owner, 2026-12-13, #344)
- [D228](../decisions/D0228-a-node-has-a-label-owner-2026-12-13-344.md) (R29): A node has a label (owner, 2026-12-13, #344)
- [D229](../decisions/D0229-snapshot-walks-the-graph-into-plain-data-owner-2026-12-13.md) (R30): `snapshot` walks the graph into plain data (owner, 2026-12-13, #344)
- [D230](../decisions/D0230-a-node-reports-to-a-tracer-it-is-given-owner-2026-12-13-356.md) (R31): A node reports to a tracer it is given (owner, 2026-12-13, #356)
- [D231](../decisions/D0231-a-view-s-intrinsics-are-sealed-not-hidden-owner-2026-12-13.md) (R32): A view's intrinsics are sealed, not hidden (owner, 2026-12-13, #357)
- [D232](../decisions/D0232-every-receiver-and-subscription-nun-builds-is-frozen-owner.md) (R33): Every receiver and subscription nun builds is frozen (owner, 2026-12-14, #362)
- [D233](../decisions/D0233-let-is-renamed-through-owner-2026-12-14-373.md) (R34): `let` is renamed `through` (owner, 2026-12-14, #373)

## Prototype choices (yours to confirm)

_Reviewed by the owner (2026-12-14, #373): every choice still open here is
confirmed, except P15, which R34 replaces; P3's and P21's markers are
closed below._

- [D234](../decisions/D0234-layout-three-main-mini-features-four-flat-ones-an-internal.md) (P1): Layout: three main/mini features, four flat ones, an internal kernel
- [D235](../decisions/D0235-the-variants-are-next-done-failed-and-closed.md) (P2): The variants are `Next`, `Done`, `Failed` and `Closed`
- [D236](../decisions/D0236-typed-errors-signal-t-e-owner-2026-11-24.md) (P3): Typed errors: `Signal<T, E>` (owner, 2026-11-24)
- [D237](../decisions/D0237-closer-is-sender-receiver-owner-2026-11-24.md) (P4): `Closer` is `"sender" | "receiver"` (owner, 2026-11-24)
- [D238](../decisions/D0238-one-sender-per-channel-so-its-close-ends-the-stream-the.md) (P5): One sender per channel, so its close ends the stream; the receiver lives on
- [D239](../decisions/D0239-a-sender-also-ends-the-stream-done-and-fail-error.md) (P6): A sender also ends the stream: `done()` and `fail(error)`
- [D240](../decisions/D0240-each-delivery-returns-result-void-terminal-unknown.md) (P7): Each delivery returns `Result<void, Terminal<unknown>>`
- [D241](../decisions/D0241-the-views-encapsulation.md) (P8): The views' encapsulation
- [D242](../decisions/D0242-lifetimes-lifetime-directly-not-resource.md) (P9): Lifetimes: `Lifetime` directly, not `Resource`
- [D243](../decisions/D0243-the-subscription-status-active-ended-terminal-unsubscribed.md) (P10): The subscription status: `Active | Ended(terminal) | Unsubscribed`
- [D244](../decisions/D0244-a-throwing-observer-is-unsubscribed-owner-2026-11-24.md) (P11): A throwing observer is unsubscribed (owner, 2026-11-24)
- [D245](../decisions/D0245-merge-s-terminals-owner-2026-11-24.md) (P12): `merge`'s terminals (owner, 2026-11-24)
- [D246](../decisions/D0246-debounce-s-terminals.md) (P13): `debounce`'s terminals
- [D247](../decisions/D0247-stamp-counts-per-receiver.md) (P14): `stamp` counts per receiver
- [D248](../decisions/D0248-let-is-exported-under-its-own-name.md) (P15): `let` is exported under its own name
- [D249](../decisions/D0249-the-scheduler.md) (P16): The scheduler
- [D250](../decisions/D0250-the-async-edge.md) (P17): The async edge
- [D251](../decisions/D0251-main-hands-out-main-signals-owner-2026-11-24.md) (P18): Main hands out main signals (owner, 2026-11-24)
- [D252](../decisions/D0252-no-buffer-config-no-default-scheduler.md) (P19): No buffer config, no default scheduler
- [D253](../decisions/D0253-supporting-changes-outside-the-package.md) (P20): Supporting changes outside the package
- [D254](../decisions/D0254-a-combinator-s-panic-goes-downstream-as-panicked-owner-2026.md) (P21): A combinator's panic goes downstream as `Panicked` (owner, 2026-11-24)

## How the sketch's departures were resolved

1. No channel disposal: by design; close both views, or adopt both into one
   lifetime (P4).
2. A sender's close ended the node for everyone: with one sender per channel
   that is the stream's end; the receiver lives on (P5).
3. No `Receiver.close()`: added; it delivers `Closed({ by: "receiver" })`.
4. Ignored buffer config: removed (P19).
5. No delivery policy: deferred (#113); fan-out only broadcasts.
6. `merge` lost `closed`'s `by`: fixed (P12).
7. No connection identity on `closed`: moot, since each receiver has one
   upstream node.
8. No enum framework: `Signal` and `SubscriptionStatus` are Option-style
   enums.
9. Status didn't lead the stream: it does (P10).
10. TS `private` instead of `#private`: fixed (P8).
11. No variance annotations: `Sender<in T>`, `Receiver<out T>`, tested both
    ways.
12. No main/mini: done (P1).
13. No sender sugar: not needed.
14. A module-level mutable default scheduler: gone (P16).
15. No `using`: every view and subscription supports it.
16. A throwing observer broke delivery: it is unsubscribed, and the rest
    still hear (P11).

## Deferred (#113)

`zip` (`combineLatest` is atum's, R26); a
`broadcast` node; fan-out policies on the receiver; blocking backpressure,
buffer capacity and `onFull`; island transport, serialization and
cross-realm ordering; named channels; endpoints that own one another; an
`observeOn` scheduler pin; notifications from `@sekhmet/machine` (#102).
