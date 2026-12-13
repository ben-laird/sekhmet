import type { AllowlistEntry } from "./allowlist.ts";
import { RATCHETED } from "./ratcheted.ts";

/**
 * Each nun file, its public type, and the cross-package type it names
 * (#11; nun is #113). Re-exporting one moves the error to the types it names
 * (`PanicBoundary` to `PanicRuntime`, then `Vow` and `Outcome`), so they stay.
 * `Receiver`'s `ReceiverParams` stays: its internal constructor names it.
 * So does `AUDIENCE`, the internal key a `Sender` and an `OperatorSink`
 * hold their audience under, which only mini's `audience` reads (nun R18),
 * and `PANICS`, the internal key a `Sender` holds its panic runtime under,
 * which only nun's sender combinators read (nun R22).
 * The `Sender` interface merged for that key names its members
 * `Sender["…"]`.
 */
const NUN_PRIVATE_TYPE_REFS: readonly (readonly [string, string, string])[] = [
	["channel/channel.ts", "channel", "PanicBoundary"],
	["ending/mini/core.ts", "Variants", "Split"],
	["ending/mini/core.ts", "Ending", "Enum"],
	["ending/main/mod.ts", "Ending.prototype.closed", "Option"],
	["ending/main/mod.ts", "Ending.prototype.isDone", "Enum"],
	["ending/main/mod.ts", "Ending.prototype.isDone", "Isolate"],
	["ending/mini/accessors.ts", "closed", "Option"],
	["ending/mini/predicates.ts", "isDone", "Enum"],
	["ending/mini/predicates.ts", "isDone", "Isolate"],
	["ending/mini/predicates.ts", "isClosed", "Enum"],
	["ending/mini/predicates.ts", "isClosed", "Isolate"],
	["ending/mini/predicates.ts", "isClosedAnd", "Enum"],
	["ending/mini/predicates.ts", "isClosedAnd", "Isolate"],
	["presence/mini/core.ts", "Variants", "Split"],
	["presence/mini/core.ts", "Presence", "Enum"],
	["presence/main/mod.ts", "Presence.prototype.joined", "Option"],
	["presence/main/mod.ts", "Presence.prototype.isJoined", "Enum"],
	["presence/main/mod.ts", "Presence.prototype.isJoined", "Isolate"],
	["presence/mini/accessors.ts", "joined", "Option"],
	["presence/mini/accessors.ts", "left", "Option"],
	["presence/mini/predicates.ts", "isJoined", "Enum"],
	["presence/mini/predicates.ts", "isJoined", "Isolate"],
	["presence/mini/predicates.ts", "isJoinedAnd", "Enum"],
	["presence/mini/predicates.ts", "isJoinedAnd", "Isolate"],
	["presence/mini/predicates.ts", "isLeft", "Enum"],
	["presence/mini/predicates.ts", "isLeft", "Isolate"],
	["presence/mini/predicates.ts", "isLeftAnd", "Enum"],
	["presence/mini/predicates.ts", "isLeftAnd", "Isolate"],
	["receiver/main/core.ts", 'Values["ended"]', "Vow"],
	["receiver/main/core.ts", 'Values["ended"]', "Outcome"],
	["receiver/mini/operator.ts", 'OperatorSink["forward"]', "Outcome"],
	["receiver/mini/operator.ts", 'OperatorSink["AUDIENCE"]', "AUDIENCE"],
	["receiver/main/receiver.ts", "Receiver.prototype.lifetime", "Lifetime"],
	["receiver/main/receiver.ts", "Receiver.prototype.failFast", "Result"],
	["receiver/main/receiver.ts", "Receiver.prototype.firstWhere", "Vow"],
	["receiver/main/receiver.ts", "Receiver.prototype.firstWhere", "Outcome"],
	["receiver/mini/channel.ts", "channel", "PanicBoundary"],
	["receiver/mini/core.ts", "Receiver", "Struct"],
	["receiver/mini/core.ts", "Receiver", "ReceiverParams"],
	["receiver/mini/core.ts", "lifetime", "Lifetime"],
	["receiver/mini/core.ts", 'Values["ended"]', "Vow"],
	["receiver/mini/core.ts", 'Values["ended"]', "Outcome"],
	["receiver/mini/fail-fast.ts", "failFast", "Result"],
	["receiver/mini/first-where.ts", "firstWhere", "Vow"],
	["receiver/mini/first-where.ts", "firstWhere", "Outcome"],
	["receiver/mini/first-where.ts", "firstWhere", "Result"],
	["sender/main/mod.ts", "Deliver", "Result"],
	["sender/main/mod.ts", "Sender.prototype.send", "Result"],
	["sender/mini/sender.ts", "Deliver", "Result"],
	["sender/mini/sender.ts", 'Sender["send"]', "Result"],
	["sender/mini/sender.ts", 'Sender["lifetime"]', "Lifetime"],
	["sender/mini/sender.ts", 'Sender["AUDIENCE"]', "AUDIENCE"],
	["sender/mini/sender.ts", 'Sender["PANICS"]', "PANICS"],
	["sender/mini/sender.ts", 'Sender["PANICS"]', "PanicBoundary"],
	["signal/main/mod.ts", "Signal.prototype.ended", "Option"],
	["signal/main/mod.ts", "Signal.prototype.ended", "Outcome"],
	["signal/main/mod.ts", "Signal.prototype.isNext", "Enum"],
	["signal/main/mod.ts", "Signal.prototype.isNext", "Isolate"],
	["signal/main/mod.ts", "Signal.prototype.mapEnded", "Outcome"],
	["signal/main/mod.ts", "Signal.prototype.struct", "struct"],
	["signal/main/mod.ts", "Signal.prototype.struct", "RawEnum"],
	["signal/main/mod.ts", "SignalVariants", "Split"],
	["signal/main/mod.ts", "SignalVariants", "Outcome"],
	["signal/main/mod.ts", "SignalVariants", "Eliminate"],
	["signal/main/mod.ts", "Ended", "Outcome"],
	["signal/mini/accessors.ts", "ended", "Option"],
	["signal/mini/accessors.ts", "ended", "Outcome"],
	["signal/mini/core.ts", "Variants", "Split"],
	["signal/mini/core.ts", "Variants", "Outcome"],
	["signal/mini/core.ts", "Signal", "Enum"],
	["signal/mini/core.ts", "Ended", "Outcome"],
	["signal/mini/core.ts", "SignalValue", "struct"],
	["signal/mini/core.ts", "SignalEnd", "struct"],
	["signal/mini/predicates.ts", "isNext", "Enum"],
	["signal/mini/predicates.ts", "isNext", "Isolate"],
	["signal/mini/predicates.ts", "isNextAnd", "Enum"],
	["signal/mini/predicates.ts", "isNextAnd", "Isolate"],
	["signal/mini/predicates.ts", "isEnded", "Enum"],
	["signal/mini/predicates.ts", "isEnded", "Isolate"],
	["signal/mini/predicates.ts", "isEndedAnd", "Outcome"],
	["signal/mini/predicates.ts", "isEndedAnd", "Enum"],
	["signal/mini/predicates.ts", "isEndedAnd", "Isolate"],
	["signal/mini/transform.ts", "mapEnded", "Outcome"],
	["signal/mini/transform.ts", "inspectEnded", "Outcome"],
	["signal/mini/unwrap.ts", "unwrapOrElse", "Outcome"],
	["signal/mini/unwrap.ts", "expectEnded", "Outcome"],
	["signal/mini/unwrap.ts", "unwrapEnded", "Outcome"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.ended", "Option"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.ended", "Outcome"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.isActive", "Enum"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.isActive", "Isolate"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.struct", "struct"],
	["status/main/mod.ts", "SubscriptionStatus.prototype.struct", "RawEnum"],
	["status/main/mod.ts", "SubscriptionStatusVariants", "Split"],
	["status/main/mod.ts", "SubscriptionStatusVariants", "Outcome"],
	["status/main/mod.ts", "SubscriptionStatusVariants", "Eliminate"],
	["status/main/mod.ts", "Ended", "Outcome"],
	["status/mini/accessors.ts", "ended", "Option"],
	["status/mini/accessors.ts", "ended", "Outcome"],
	["status/mini/core.ts", "Variants", "Split"],
	["status/mini/core.ts", "Variants", "Outcome"],
	["status/mini/core.ts", "SubscriptionStatus", "Enum"],
	["status/mini/core.ts", "Ended", "Outcome"],
	["status/mini/predicates.ts", "isActive", "Enum"],
	["status/mini/predicates.ts", "isActive", "Isolate"],
	["status/mini/predicates.ts", "isEnded", "Enum"],
	["status/mini/predicates.ts", "isEnded", "Isolate"],
	["status/mini/predicates.ts", "isEndedAnd", "Outcome"],
	["status/mini/predicates.ts", "isEndedAnd", "Enum"],
	["status/mini/predicates.ts", "isEndedAnd", "Isolate"],
	["status/mini/predicates.ts", "isUnsubscribed", "Enum"],
	["status/mini/predicates.ts", "isUnsubscribed", "Isolate"],
	["status/mini/unwrap.ts", "expectEnded", "Outcome"],
	["status/mini/unwrap.ts", "unwrapEnded", "Outcome"],
	[
		"subscription/mini/subscription.ts",
		"Subscription.prototype.lifetime",
		"Lifetime",
	],
	// `ended` is a dispatch signal of a `FinalStatus`, the status narrowed
	// past `Active` (#324)
	...["subscription/mini/subscription.ts", "subscription/main/mod.ts"].flatMap(
		(file) => {
			return [
				[file, "Subscription.prototype.ended", "DispatchSignal"],
				[file, "FinalStatus", "Eliminate"],
				[file, "FinalStatus", "Enum"],
			] as const;
		},
	),
];

/**
 * Each seshat file, its public type, and the cross-package type it names
 * (#11; seshat is #345): `transact` hands out a main `Result` and takes a
 * mini one, `current` hands out a main `Option`, the context is a `Struct`,
 * the panic guards narrow to a `Panic` of a mini `Issue`, and
 * `RollbackReason` is an enum like any other.
 */
const SESHAT_PRIVATE_TYPE_REFS: readonly (readonly [string, string, string])[] =
	[
		[
			"transaction/transaction.ts",
			'TransactionContextParams["transact"]',
			"Result",
		],
		[
			"transaction/transaction.ts",
			'TransactionContextParams["current"]',
			"Option",
		],
		["transaction/transaction.ts", "TransactionContext", "Struct"],
		["transaction/transaction.ts", "current", "Option"],
		["transaction/transaction.ts", "transact", "Result"],
		["transaction/failures.ts", "isRollbackFailedPanic", "Panic"],
		["transaction/failures.ts", "isRollbackFailedPanic", "Issue"],
		["transaction/failures.ts", "isCommitHooksThrewPanic", "Panic"],
		["transaction/failures.ts", "isCommitHooksThrewPanic", "Issue"],
		["rollback-reason/mini/core.ts", "Variants", "Split"],
		["rollback-reason/mini/core.ts", "RollbackReason", "Enum"],
		[
			"rollback-reason/main/mod.ts",
			"RollbackReason.prototype.aborted",
			"Option",
		],
		[
			"rollback-reason/main/mod.ts",
			"RollbackReason.prototype.isAborted",
			"Enum",
		],
		[
			"rollback-reason/main/mod.ts",
			"RollbackReason.prototype.isAborted",
			"Isolate",
		],
		["rollback-reason/mini/accessors.ts", "aborted", "Option"],
		["rollback-reason/mini/accessors.ts", "panicked", "Option"],
		...["isAborted", "isAbortedAnd", "isPanicked", "isPanickedAnd"].flatMap(
			(predicate) => {
				return [
					["rollback-reason/mini/predicates.ts", predicate, "Enum"],
					["rollback-reason/mini/predicates.ts", predicate, "Isolate"],
				] as const;
			},
		),
	];

/**
 * Readiness failures known on `main` that wait on tracked work. Each entry
 * names its issue; remove it when the issue lands (a stale entry fails the
 * gate). Never add an entry to get a new failure past the gate. The
 * per-file counts of `ratcheted.ts` come first.
 */
export const ALLOWLIST: readonly AllowlistEntry[] = [
	...RATCHETED,
	// Cross-package types (Struct, Enum, Split, Result) in public signatures
	// that the package does not re-export; how to resolve them is undecided
	...[
		["OpenPolicy", "FailureMode"],
		["failClosed", "FailureMode"],
		['BreakerOptions["panics"]', "PanicBoundary"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef("breaker/src/breaker.ts", publicType, privateType);
	}),
	privateTypeRef("breaker/src/spec.ts", "BreakerSpec", "Spec"),
	...[
		["event/mini/accessors.ts", "success"],
		["event/mini/accessors.ts", "failure"],
		["event/mini/accessors.ts", "release"],
		["event/main/mod.ts", "BreakerEvent.prototype.success"],
		["guard-error/mini/accessors.ts", "failed"],
		["guard-error/mini/accessors.ts", "blocked"],
		["guard-error/main/mod.ts", "GuardError.prototype.failed"],
		["state/mini/accessors.ts", "closed"],
		["state/mini/accessors.ts", "open"],
		["state/mini/accessors.ts", "halfOpen"],
		["state/main/mod.ts", "BreakerState.prototype.closed"],
	].map(([file = "", publicType = ""]) => {
		return privateTypeRef(`breaker/src/${file}`, publicType, "Option");
	}),
	...[
		["BreakerEventVariants", "Split"],
		["BreakerEvent", "Enum"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"breaker/src/event/mini/core.ts",
			publicType,
			privateType,
		);
	}),
	...["Success", "Failure", "Probe", "Trial", "Release"].flatMap(
		(predicate) => {
			return [
				privateTypeRef("breaker/src/event/mini/core.ts", predicate, "Enum"),
				privateTypeRef("breaker/src/event/mini/core.ts", predicate, "Isolate"),
			];
		},
	),
	...[
		"isSuccess",
		"isSuccessAnd",
		"isFailure",
		"isFailureAnd",
		"isProbe",
		"isTrial",
		"isRelease",
		"isReleaseAnd",
	].flatMap((predicate) => {
		return [
			privateTypeRef("breaker/src/event/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef(
				"breaker/src/event/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...[
		"BreakerEvent.prototype.isSuccess",
		"Success",
		"Failure",
		"Probe",
		"Trial",
		"Release",
	].flatMap((predicate) => {
		return [
			privateTypeRef("breaker/src/event/main/mod.ts", predicate, "Enum"),
			privateTypeRef("breaker/src/event/main/mod.ts", predicate, "Isolate"),
		];
	}),
	...[
		["Variants", "Split"],
		["GuardError", "Enum"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"breaker/src/guard-error/mini/core.ts",
			publicType,
			privateType,
		);
	}),
	...["isFailed", "isFailedAnd", "isBlocked", "isBlockedAnd"].flatMap(
		(predicate) => {
			return [
				privateTypeRef(
					"breaker/src/guard-error/mini/predicates.ts",
					predicate,
					"Enum",
				),
				privateTypeRef(
					"breaker/src/guard-error/mini/predicates.ts",
					predicate,
					"Isolate",
				),
			];
		},
	),
	...["GuardError.prototype.isFailed"].flatMap((predicate) => {
		return [
			privateTypeRef("breaker/src/guard-error/main/mod.ts", predicate, "Enum"),
			privateTypeRef(
				"breaker/src/guard-error/main/mod.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...[
		["Variants", "Split"],
		["BreakerState", "Enum"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"breaker/src/state/mini/core.ts",
			publicType,
			privateType,
		);
	}),
	...[
		"isClosed",
		"isClosedAnd",
		"isOpen",
		"isOpenAnd",
		"isHalfOpen",
		"isHalfOpenAnd",
	].flatMap((predicate) => {
		return [
			privateTypeRef("breaker/src/state/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef(
				"breaker/src/state/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...["BreakerState.prototype.isClosed"].flatMap((predicate) => {
		return [
			privateTypeRef("breaker/src/state/main/mod.ts", predicate, "Enum"),
			privateTypeRef("breaker/src/state/main/mod.ts", predicate, "Isolate"),
		];
	}),
	privateTypeRef(
		"dispatch/src/controller.ts",
		"DispatchController.prototype.dispatch",
		"Option",
	),
	privateTypeRef(
		"dispatch/src/signal.ts",
		"DispatchSignal.prototype.poll",
		"Poll",
	),
	privateTypeRef(
		"dispatch/src/signal.ts",
		"DispatchSignal.prototype.toVow",
		"Vow",
	),
	privateTypeRef("effect/src/effect/mini/effect.ts", "EffectResult", "Result"),
	privateTypeRef("effect/src/effect/mini/effect.ts", "Effect", "Struct"),
	privateTypeRef("effect/src/fiber/mini/fiber.ts", "Fiber", "Struct"),
	// A fiber's result is spelled out, so gen-main converts it (#277)
	...(
		[
			["fiber/main/mod.ts", "Fiber.prototype.join"],
			["fiber/mini/fiber.ts", "join"],
			["fiber-state/main/mod.ts", "FiberState.prototype.complete"],
			["fiber-state/main/mod.ts", "FiberState.prototype.unwrapCompleteOr"],
			["fiber-state/mini/accessors.ts", "complete"],
			["fiber-state/mini/predicates.ts", "isCompleteAnd"],
			["fiber-state/mini/unwrap.ts", "expectComplete"],
			["fiber-state/mini/unwrap.ts", "unwrapComplete"],
			["fiber-state/mini/unwrap.ts", "unwrapCompleteOr"],
			["fiber-state/mini/unwrap.ts", "unwrapCompleteOrElse"],
		] as const
	).map(([file, publicType]) => {
		return privateTypeRef(`effect/src/${file}`, publicType, "Result");
	}),
	privateTypeRef("effect/src/runtime/runtime.ts", "Runtime", "Struct"),
	privateTypeRef("effect/src/runtime/runtime.ts", "ExecutionContext", "Struct"),
	// effect's enums (#110): each a main/mini feature, its predicates
	// returning Enum/Isolate narrowings and its accessors an Option
	...(
		[
			["continuation/main/mod.ts", "Continuation.prototype.ready", "Option"],
			["continuation/main/mod.ts", "Continuation.prototype.isReady", "Enum"],
			["continuation/main/mod.ts", "Continuation.prototype.isReady", "Isolate"],
			["continuation/mini/accessors.ts", "ready", "Option"],
			["continuation/mini/accessors.ts", "async", "Option"],
			["continuation/mini/accessors.ts", "deferred", "Option"],
			["continuation/mini/accessors.ts", "chained", "Option"],
			["continuation/mini/core.ts", "Variants", "Split"],
			["continuation/mini/core.ts", "Continuation", "Enum"],
			["continuation/mini/predicates.ts", "isReady", "Enum"],
			["continuation/mini/predicates.ts", "isReady", "Isolate"],
			["continuation/mini/predicates.ts", "isReadyAnd", "Enum"],
			["continuation/mini/predicates.ts", "isReadyAnd", "Isolate"],
			["continuation/mini/predicates.ts", "isAsync", "Enum"],
			["continuation/mini/predicates.ts", "isAsync", "Isolate"],
			["continuation/mini/predicates.ts", "isAsyncAnd", "Enum"],
			["continuation/mini/predicates.ts", "isAsyncAnd", "Isolate"],
			["continuation/mini/predicates.ts", "isDeferred", "Enum"],
			["continuation/mini/predicates.ts", "isDeferred", "Isolate"],
			["continuation/mini/predicates.ts", "isDeferredAnd", "Enum"],
			["continuation/mini/predicates.ts", "isDeferredAnd", "Isolate"],
			["continuation/mini/predicates.ts", "isChained", "Enum"],
			["continuation/mini/predicates.ts", "isChained", "Isolate"],
			["continuation/mini/predicates.ts", "isChainedAnd", "Enum"],
			["continuation/mini/predicates.ts", "isChainedAnd", "Isolate"],
			["effect-error/main/mod.ts", "EffectError.prototype.failed", "Option"],
			["effect-error/main/mod.ts", "EffectError.prototype.isFailed", "Enum"],
			["effect-error/main/mod.ts", "EffectError.prototype.isFailed", "Isolate"],
			["effect-error/mini/accessors.ts", "failed", "Option"],
			["effect-error/mini/accessors.ts", "exceptionOccurred", "Option"],
			["effect-error/mini/core.ts", "Variants", "Split"],
			["effect-error/mini/core.ts", "EffectError", "Enum"],
			["effect-error/mini/predicates.ts", "isFailed", "Enum"],
			["effect-error/mini/predicates.ts", "isFailed", "Isolate"],
			["effect-error/mini/predicates.ts", "isFailedAnd", "Enum"],
			["effect-error/mini/predicates.ts", "isFailedAnd", "Isolate"],
			["effect-error/mini/predicates.ts", "isExceptionOccurred", "Enum"],
			["effect-error/mini/predicates.ts", "isExceptionOccurred", "Isolate"],
			["effect-error/mini/predicates.ts", "isExceptionOccurredAnd", "Enum"],
			["effect-error/mini/predicates.ts", "isExceptionOccurredAnd", "Isolate"],
			["fiber-error/main/mod.ts", "FiberError.prototype.failed", "Option"],
			["fiber-error/main/mod.ts", "FiberError.prototype.isFailed", "Enum"],
			["fiber-error/main/mod.ts", "FiberError.prototype.isFailed", "Isolate"],
			["fiber-error/mini/accessors.ts", "failed", "Option"],
			["fiber-error/mini/accessors.ts", "panicked", "Option"],
			["fiber-error/mini/core.ts", "FiberResult", "Result"],
			["fiber-error/mini/core.ts", "Variants", "Split"],
			["fiber-error/mini/core.ts", "FiberError", "Enum"],
			["fiber-error/mini/predicates.ts", "isFailed", "Enum"],
			["fiber-error/mini/predicates.ts", "isFailed", "Isolate"],
			["fiber-error/mini/predicates.ts", "isFailedAnd", "Enum"],
			["fiber-error/mini/predicates.ts", "isFailedAnd", "Isolate"],
			["fiber-error/mini/predicates.ts", "isCancelled", "Enum"],
			["fiber-error/mini/predicates.ts", "isCancelled", "Isolate"],
			["fiber-error/mini/predicates.ts", "isPanicked", "Enum"],
			["fiber-error/mini/predicates.ts", "isPanicked", "Isolate"],
			["fiber-error/mini/predicates.ts", "isPanickedAnd", "Enum"],
			["fiber-error/mini/predicates.ts", "isPanickedAnd", "Isolate"],
			["fiber-state/main/mod.ts", "FiberState.prototype.queued", "Option"],
			["fiber-state/main/mod.ts", "FiberState.prototype.isQueued", "Enum"],
			["fiber-state/main/mod.ts", "FiberState.prototype.isQueued", "Isolate"],
			["fiber-state/mini/accessors.ts", "queued", "Option"],
			["fiber-state/mini/accessors.ts", "running", "Option"],
			["fiber-state/mini/accessors.ts", "suspended", "Option"],
			["fiber-state/mini/accessors.ts", "complete", "Option"],
			["fiber-state/mini/core.ts", "Variants", "Split"],
			["fiber-state/mini/core.ts", "FiberState", "Enum"],
			["fiber-state/mini/predicates.ts", "isQueued", "Enum"],
			["fiber-state/mini/predicates.ts", "isQueued", "Isolate"],
			["fiber-state/mini/predicates.ts", "isQueuedAnd", "Enum"],
			["fiber-state/mini/predicates.ts", "isQueuedAnd", "Isolate"],
			["fiber-state/mini/predicates.ts", "isRunning", "Enum"],
			["fiber-state/mini/predicates.ts", "isRunning", "Isolate"],
			["fiber-state/mini/predicates.ts", "isRunningAnd", "Enum"],
			["fiber-state/mini/predicates.ts", "isRunningAnd", "Isolate"],
			["fiber-state/mini/predicates.ts", "isSuspended", "Enum"],
			["fiber-state/mini/predicates.ts", "isSuspended", "Isolate"],
			["fiber-state/mini/predicates.ts", "isSuspendedAnd", "Enum"],
			["fiber-state/mini/predicates.ts", "isSuspendedAnd", "Isolate"],
			["fiber-state/mini/predicates.ts", "isComplete", "Enum"],
			["fiber-state/mini/predicates.ts", "isComplete", "Isolate"],
			["fiber-state/mini/predicates.ts", "isCompleteAnd", "Enum"],
			["fiber-state/mini/predicates.ts", "isCompleteAnd", "Isolate"],
			[
				"scheduler-state/main/mod.ts",
				"SchedulerState.prototype.isIdle",
				"Enum",
			],
			[
				"scheduler-state/main/mod.ts",
				"SchedulerState.prototype.isIdle",
				"Isolate",
			],
			["scheduler-state/mini/core.ts", "Variants", "Split"],
			["scheduler-state/mini/core.ts", "SchedulerState", "Enum"],
			["scheduler-state/mini/predicates.ts", "isIdle", "Enum"],
			["scheduler-state/mini/predicates.ts", "isIdle", "Isolate"],
			["scheduler-state/mini/predicates.ts", "isScheduled", "Enum"],
			["scheduler-state/mini/predicates.ts", "isScheduled", "Isolate"],
			["scheduler-state/mini/predicates.ts", "isRunning", "Enum"],
			["scheduler-state/mini/predicates.ts", "isRunning", "Isolate"],
		] as const
	).map(([file, publicType, privateType]) => {
		return privateTypeRef(`effect/src/${file}`, publicType, privateType);
	}),
	privateTypeRef("enum/src/core/mini/core.ts", "Enum", "Struct"),
	privateTypeRef("enum/src/latch-slot/mini/core.ts", "LatchSlot", "Struct"),
	privateTypeRef("enum/src/option-slot/mini/core.ts", "OptionSlot", "Struct"),
	privateTypeRef("issue/src/issue/mini/core.ts", "Issue", "Struct"),
	privateTypeRef("issue/src/issue/mini/raise.ts", "toPanic", "Panic"),
	privateTypeRef(
		"issue/src/issue/main/mod.ts",
		"Issue.prototype.toPanic",
		"Panic",
	),
	...["Struct", "Vow", "Outcome", "Result"].map((privateType) => {
		return privateTypeRef(
			"breaker/src/recovery/mini/core.ts",
			"Recovery",
			privateType,
		);
	}),
	privateTypeRef("breaker/src/recovery/mini/core.ts", "run", "Vow"),
	privateTypeRef("breaker/src/recovery/mini/core.ts", "run", "Outcome"),
	privateTypeRef("breaker/src/recovery/mini/core.ts", "run", "Result"),
	privateTypeRef("breaker/src/recovery/mini/core.ts", "sync", "Result"),
	privateTypeRef(
		"breaker/src/recovery/mini/promise.ts",
		'FromPromiseOptions["panics"]',
		"PanicBoundary",
	),
	privateTypeRef("breaker/src/recovery/mini/transform.ts", "andThen", "Vow"),
	privateTypeRef(
		"breaker/src/recovery/mini/transform.ts",
		"andThen",
		"Outcome",
	),
	privateTypeRef("breaker/src/recovery/mini/transform.ts", "andThen", "Result"),
	...(
		[
			["Recovery.prototype.run", "Vow"],
			["Recovery.prototype.run", "Outcome"],
			["Recovery.prototype.run", "Result"],
			["Recovery.prototype.andThen", "Outcome"],
			["Recovery.prototype.andThen", "Result"],
			["Recovery.prototype.andThen", "Vow"],
			["sync", "Result"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"breaker/src/recovery/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["event/mini/core.ts", "Variants", "Split"],
		["event/mini/core.ts", "JobEvent", "Enum"],
		["event/main/mod.ts", "JobEvent.prototype.struct", "RawEnum"],
		["event/main/mod.ts", "JobEvent.prototype.struct", "struct"],
		["event/main/mod.ts", "JobEventVariants", "Eliminate"],
		["event/main/mod.ts", "JobEventVariants", "Split"],
		["event/main/mod.ts", "JobEvent.prototype.started", "Option"],
		["graph-error/mini/core.ts", "Variants", "Split"],
		["graph-error/mini/core.ts", "GraphError", "Enum"],
		["graph-error/main/mod.ts", "GraphError.prototype.duplicateName", "Option"],
	].map(([file = "", publicType = "", privateType = ""]) => {
		return privateTypeRef(`job/src/${file}`, publicType, privateType);
	}),
	...[
		"started",
		"stepStarted",
		"stepSucceeded",
		"stepFailed",
		"finished",
		"skipped",
		"blocked",
		"cancelled",
	].map((accessor) => {
		return privateTypeRef(
			"job/src/event/mini/accessors.ts",
			accessor,
			"Option",
		);
	}),
	...["duplicateName", "duplicateKey", "undeclaredGuardRead", "cycle"].map(
		(accessor) => {
			return privateTypeRef(
				"job/src/graph-error/mini/accessors.ts",
				accessor,
				"Option",
			);
		},
	),
	...[
		["event", "Started"],
		["event", "StepStarted"],
		["event", "StepSucceeded"],
		["event", "StepFailed"],
		["event", "Finished"],
		["event", "Skipped"],
		["event", "Blocked"],
		["event", "Cancelled"],
		["graph-error", "DuplicateName"],
		["graph-error", "DuplicateKey"],
		["graph-error", "UndeclaredGuardRead"],
		["graph-error", "Cycle"],
	]
		.flatMap(([feature = "", kind = ""]) => {
			return [
				[`job/src/${feature}/mini/predicates.ts`, `is${kind}`],
				[`job/src/${feature}/mini/predicates.ts`, `is${kind}And`],
			];
		})
		.concat([
			["job/src/event/main/mod.ts", "JobEvent.prototype.isStarted"],
			[
				"job/src/graph-error/main/mod.ts",
				"GraphError.prototype.isDuplicateName",
			],
		])
		.flatMap(([file = "", predicate = ""]) => {
			return [
				privateTypeRef(file, predicate, "Enum"),
				privateTypeRef(file, predicate, "Isolate"),
			];
		}),
	// {}
	privateTypeRef("job/src/job.ts", "Job", "Struct"),
	privateTypeRef("job/src/need.ts", "Need", "Struct"),
	privateTypeRef("job/src/need.ts", "Field", "Struct"),
	privateTypeRef("job/src/end/mini/core.ts", "JobEnd", "Enum"),
	privateTypeRef("job/src/end/mini/accessors.ts", "succeeded", "Option"),
	privateTypeRef("job/src/end/mini/accessors.ts", "failed", "Option"),
	privateTypeRef("job/src/end/mini/accessors.ts", "blocked", "Option"),
	...[
		"isSucceeded",
		"isSucceededAnd",
		"isFailed",
		"isSkipped",
		"isBlocked",
		"isCancelled",
		"isPassing",
		"isFailing",
		"isHealthy",
		"isUnhealthy",
	].flatMap((predicate) => {
		return [
			privateTypeRef("job/src/end/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef("job/src/end/mini/predicates.ts", predicate, "Isolate"),
		];
	}),
	privateTypeRef("job/src/end/mini/transform.ts", "toResult", "Result"),
	privateTypeRef("job/src/end/mini/transform.ts", "catchFailure", "Enum"),
	privateTypeRef("job/src/end/mini/transform.ts", "catchFailure", "Eliminate"),
	privateTypeRef("job/src/end/mini/transform.ts", "catchFailure", "Result"),
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.succeeded",
		"Option",
	),
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.isSucceeded",
		"Enum",
	),
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.isSucceeded",
		"Isolate",
	),
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.toResult",
		"Result",
	),
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.catchFailure",
		"Eliminate",
	),
	privateTypeRef("job/src/plan.ts", "planJobs", "Result"),
	privateTypeRef("job/src/run.ts", "runJobs", "Result"),
	...Object.entries({
		"adoption/main/mod.ts": {
			"Adoption.prototype.isAdopted": ["Enum", "Isolate"],
		},
		"adoption/mini/core.ts": {
			Adoption: ["Enum"],
			Variants: ["Split"],
		},
		"adoption/mini/predicates.ts": {
			isAdopted: ["Enum", "Isolate"],
			isAlreadyOwned: ["Enum", "Isolate"],
			isChildEnded: ["Enum", "Isolate"],
			isParentEnded: ["Enum", "Isolate"],
			isWouldCycle: ["Enum", "Isolate"],
		},
		"end-report.ts": {
			EndReport: ["Result"],
		},
		"lifetime.ts": {
			"Lifetime.prototype.endWhen": ["Unsubscribe"],
			"Lifetime.prototype.ending": ["DispatchSignal"],
			"Lifetime.prototype.value": ["Option"],
		},
		"phase/main/mod.ts": {
			Ended: ["Result"],
			"Phase.prototype.alive": ["Option"],
			"Phase.prototype.ended": ["Result"],
			"Phase.prototype.isAlive": ["Enum", "Isolate"],
			"Phase.prototype.struct": ["RawEnum", "struct"],
			"Phase.prototype.unwrapEndedOr": ["Result"],
			PhaseVariants: ["Eliminate", "Result", "Split"],
		},
		"phase/mini/accessors.ts": {
			alive: ["Option"],
			ended: ["Option", "Result"],
			ending: ["Option"],
		},
		"phase/mini/core.ts": {
			'EndFailure["panics"]': ["Panic"],
			Ended: ["Result"],
			Phase: ["Enum"],
			Variants: ["Result", "Split"],
		},
		"phase/mini/predicates.ts": {
			isAlive: ["Enum", "Isolate"],
			isAliveAnd: ["Enum", "Isolate"],
			isEnded: ["Enum", "Isolate"],
			isEndedAnd: ["Enum", "Isolate", "Result"],
			isEnding: ["Enum", "Isolate"],
			isEndingAnd: ["Enum", "Isolate"],
		},
		"phase/mini/unwrap.ts": {
			expectEnded: ["Result"],
			unwrapEnded: ["Result"],
			unwrapEndedOr: ["Result"],
			unwrapEndedOrElse: ["Result"],
		},
		"registration/main/mod.ts": {
			AfterEnd: ["Panic", "Result", "Vow"],
			Registered: ["Unsubscribe"],
			"Registration.prototype.afterEnd": ["Panic", "Result", "Vow"],
			"Registration.prototype.isRegistered": ["Enum", "Isolate"],
			"Registration.prototype.registered": ["Option", "Unsubscribe"],
			"Registration.prototype.struct": ["RawEnum", "struct"],
			"Registration.prototype.unwrapAfterEndOr": ["Result", "Vow"],
			RegistrationVariants: ["Eliminate", "Panic", "Result", "Split", "Vow"],
		},
		"registration/mini/accessors.ts": {
			afterEnd: ["Option", "Panic", "Result", "Vow"],
			registered: ["Option", "Unsubscribe"],
		},
		"registration/mini/core.ts": {
			AfterEnd: ["Panic", "Result", "Vow"],
			Registered: ["Unsubscribe"],
			Registration: ["Enum"],
			Variants: ["Panic", "Result", "Split", "Unsubscribe", "Vow"],
		},
		"registration/mini/predicates.ts": {
			isAfterEnd: ["Enum", "Isolate"],
			isAfterEndAnd: ["Enum", "Isolate", "Panic", "Result", "Vow"],
			isDuringEnd: ["Enum", "Isolate"],
			isRegistered: ["Enum", "Isolate"],
			isRegisteredAnd: ["Enum", "Isolate", "Unsubscribe"],
		},
		"registration/mini/unwrap.ts": {
			expectAfterEnd: ["Panic", "Result", "Vow"],
			expectRegistered: ["Unsubscribe"],
			unwrapAfterEnd: ["Panic", "Result", "Vow"],
			unwrapAfterEndOr: ["Panic", "Result", "Vow"],
			unwrapAfterEndOrElse: ["Panic", "Result", "Vow"],
			unwrapRegistered: ["Unsubscribe"],
			unwrapRegisteredOr: ["Unsubscribe"],
			unwrapRegisteredOrElse: ["Unsubscribe"],
		},
		"resource.ts": {
			"Resource.prototype.start": ["Outcome", "PanicBoundary", "Vow"],
			'SetupTeardownFailedInfo["init"]': ["Panic"],
			isSetupTeardownPanic: ["Issue", "Panic"],
		},
		"setup-end/main/mod.ts": {
			InitPanicked: ["Panic"],
			"SetupEnd.prototype.ended": ["Option"],
			"SetupEnd.prototype.initPanicked": ["Panic"],
			"SetupEnd.prototype.isEnded": ["Enum", "Isolate"],
		},
		"setup-end/mini/accessors.ts": {
			ended: ["Option"],
			initPanicked: ["Option", "Panic"],
		},
		"setup-end/mini/core.ts": {
			InitPanicked: ["Panic"],
			SetupEnd: ["Enum"],
			Variants: ["Panic", "Split"],
		},
		"setup-end/mini/predicates.ts": {
			isEnded: ["Enum", "Isolate"],
			isEndedAnd: ["Enum", "Isolate"],
			isInitPanicked: ["Enum", "Isolate"],
			isInitPanickedAnd: ["Enum", "Isolate", "Panic"],
		},
		"setup-end/mini/unwrap.ts": {
			expectInitPanicked: ["Panic"],
			unwrapInitPanicked: ["Panic"],
			unwrapInitPanickedOr: ["Panic"],
			unwrapInitPanickedOrElse: ["Panic"],
		},
		"teardown.ts": {
			'CleanupsFailedInfo["panics"]': ["Panic"],
		},
	}).flatMap(([file, refs]) => {
		return Object.entries(refs).flatMap(([publicType, privateTypes]) => {
			return privateTypes.map((privateType) => {
				return privateTypeRef(`lifetime/src/${file}`, publicType, privateType);
			});
		});
	}),
	...["mini/runtime.ts", "main/mod.ts"].map((file) => {
		return privateTypeRef(
			`panic/src/${file}`,
			'PanicRuntime["catchUnwind"]',
			"Vow",
		);
	}),
	privateTypeRef("panic/src/mini/runtime.ts", "isPanicHookFailure", "Issue"),
	privateTypeRef(
		"machine/src/machine.ts",
		'MachineOptions["panics"]',
		"PanicBoundary",
	),
	...["Outcome", "Vow", "Result"].map((privateType) => {
		return privateTypeRef("machine/src/writer.ts", "Sending", privateType);
	}),
	privateTypeRef("machine/src/rejection/mini/core.ts", "Variants", "Split"),
	privateTypeRef("machine/src/rejection/mini/core.ts", "Rejection", "Enum"),
	...["unhandled", "refused", "stale"].map((accessor) => {
		return privateTypeRef(
			"machine/src/rejection/mini/accessors.ts",
			accessor,
			"Option",
		);
	}),
	...[
		"isUnhandled",
		"isUnhandledAnd",
		"isRefused",
		"isRefusedAnd",
		"isStale",
		"isStaleAnd",
	].flatMap((predicate) => {
		return [
			privateTypeRef(
				"machine/src/rejection/mini/predicates.ts",
				predicate,
				"Enum",
			),
			privateTypeRef(
				"machine/src/rejection/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...[
		["Rejection.prototype.isUnhandled", "Enum"],
		["Rejection.prototype.isUnhandled", "Isolate"],
		["Rejection.prototype.unhandled", "Option"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"machine/src/rejection/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["Accepts", "Kinds"],
		["Accepts", "SomeVariant"],
		["Spec", "SomeVariant"],
		["SomeSpec", "SomeVariant"],
		["StateKind", "Kinds"],
		["EventKind", "Kinds"],
		["State", "Enum"],
		["StateOf", "Enum"],
		["StateOf", "SomeVariant"],
		["Event", "Enum"],
		["EventOf", "Enum"],
		["EventOf", "SomeVariant"],
		["Handler", "Result"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef("machine/src/spec.ts", publicType, privateType);
	}),
	privateTypeRef("panic/src/outcome/mini/core.ts", "Variants", "Split"),
	privateTypeRef("panic/src/outcome/mini/core.ts", "Outcome", "Enum"),
	...["isOk", "isOkAnd", "isPanicked", "isPanickedAnd"].flatMap((predicate) => {
		return [
			privateTypeRef("panic/src/outcome/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef(
				"panic/src/outcome/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"transpose",
		"Option",
	),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"flattenEither",
		"Either",
	),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"andThenOk",
		"Result",
	),
	privateTypeRef("panic/src/outcome/mini/convert.ts", "panicResult", "Result"),
	privateTypeRef("panic/src/outcome/mini/panic.ts", "panicked", "Option"),
	...(
		[
			["Outcome.prototype.isOk", "Enum"],
			["Outcome.prototype.isOk", "Isolate"],
			["Outcome.prototype.transpose", "Option"],
			["Outcome.prototype.andThenOk", "Result"],
			["Outcome.prototype.flattenEither", "Either"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"panic/src/outcome/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...["Outcome", "Vow", "Result"].map((privateType) => {
		return privateTypeRef(
			"schema/src/core/main/mod.ts",
			"Schema.prototype.parse",
			privateType,
		);
	}),
	privateTypeRef("schema/src/core/main/mod.ts", "annotation", "Option"),
	privateTypeRef("schema/src/core/mini/annotation.ts", "annotation", "Option"),
	privateTypeRef("schema/src/core/mini/issues.ts", "Issues", "Struct"),
	...[
		["SchemaIssue.prototype.invalidType", "Option"],
		["SchemaIssue.prototype.isInvalidType", "Enum"],
		["SchemaIssue.prototype.isInvalidType", "Isolate"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/issue/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["invalidType", "Option"],
		["invalidValue", "Option"],
		["invalidFormat", "Option"],
		["tooSmall", "Option"],
		["tooBig", "Option"],
		["notMultipleOf", "Option"],
		["unknownKey", "Option"],
		["invalidUnion", "Option"],
		["custom", "Option"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/issue/mini/accessors.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["SchemaIssueVariants", "Split"],
		["SchemaIssue", "Enum"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/issue/mini/core.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["isInvalidType", "Enum"],
		["isInvalidType", "Isolate"],
		["isInvalidTypeAnd", "Enum"],
		["isInvalidTypeAnd", "Isolate"],
		["isInvalidValue", "Enum"],
		["isInvalidValue", "Isolate"],
		["isInvalidValueAnd", "Enum"],
		["isInvalidValueAnd", "Isolate"],
		["isInvalidFormat", "Enum"],
		["isInvalidFormat", "Isolate"],
		["isInvalidFormatAnd", "Enum"],
		["isInvalidFormatAnd", "Isolate"],
		["isTooSmall", "Enum"],
		["isTooSmall", "Isolate"],
		["isTooSmallAnd", "Enum"],
		["isTooSmallAnd", "Isolate"],
		["isTooBig", "Enum"],
		["isTooBig", "Isolate"],
		["isTooBigAnd", "Enum"],
		["isTooBigAnd", "Isolate"],
		["isNotMultipleOf", "Enum"],
		["isNotMultipleOf", "Isolate"],
		["isNotMultipleOfAnd", "Enum"],
		["isNotMultipleOfAnd", "Isolate"],
		["isUnknownKey", "Enum"],
		["isUnknownKey", "Isolate"],
		["isUnknownKeyAnd", "Enum"],
		["isUnknownKeyAnd", "Isolate"],
		["isInvalidUnion", "Enum"],
		["isInvalidUnion", "Isolate"],
		["isInvalidUnionAnd", "Enum"],
		["isInvalidUnionAnd", "Isolate"],
		["isCustom", "Enum"],
		["isCustom", "Isolate"],
		["isCustomAnd", "Enum"],
		["isCustomAnd", "Isolate"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/issue/mini/predicates.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["SchemaNode.prototype.leafNode", "Option"],
		["SchemaNode.prototype.isOpaqueNode", "Enum"],
		["SchemaNode.prototype.isOpaqueNode", "Isolate"],
		["customData", "Option"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/node/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["leafNode", "Option"],
		["optionalNode", "Option"],
		["nullableNode", "Option"],
		["objectNode", "Option"],
		["arrayNode", "Option"],
		["tupleNode", "Option"],
		["recordNode", "Option"],
		["unionNode", "Option"],
		["discriminatedUnionNode", "Option"],
		["lazyNode", "Option"],
		["transformNode", "Option"],
		["pipeNode", "Option"],
		["readonlyNode", "Option"],
		["customNode", "Option"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/node/mini/accessors.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["Variants", "Split"],
		["SchemaNode", "Enum"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/node/mini/core.ts",
			publicType,
			privateType,
		);
	}),
	...[["customData", "Option"]].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/node/mini/custom.ts",
			publicType,
			privateType,
		);
	}),
	...[
		["isOpaqueNode", "Enum"],
		["isOpaqueNode", "Isolate"],
		["isLeafNode", "Enum"],
		["isLeafNode", "Isolate"],
		["isLeafNodeAnd", "Enum"],
		["isLeafNodeAnd", "Isolate"],
		["isOptionalNode", "Enum"],
		["isOptionalNode", "Isolate"],
		["isOptionalNodeAnd", "Enum"],
		["isOptionalNodeAnd", "Isolate"],
		["isNullableNode", "Enum"],
		["isNullableNode", "Isolate"],
		["isNullableNodeAnd", "Enum"],
		["isNullableNodeAnd", "Isolate"],
		["isObjectNode", "Enum"],
		["isObjectNode", "Isolate"],
		["isObjectNodeAnd", "Enum"],
		["isObjectNodeAnd", "Isolate"],
		["isArrayNode", "Enum"],
		["isArrayNode", "Isolate"],
		["isArrayNodeAnd", "Enum"],
		["isArrayNodeAnd", "Isolate"],
		["isTupleNode", "Enum"],
		["isTupleNode", "Isolate"],
		["isTupleNodeAnd", "Enum"],
		["isTupleNodeAnd", "Isolate"],
		["isRecordNode", "Enum"],
		["isRecordNode", "Isolate"],
		["isRecordNodeAnd", "Enum"],
		["isRecordNodeAnd", "Isolate"],
		["isUnionNode", "Enum"],
		["isUnionNode", "Isolate"],
		["isUnionNodeAnd", "Enum"],
		["isUnionNodeAnd", "Isolate"],
		["isDiscriminatedUnionNode", "Enum"],
		["isDiscriminatedUnionNode", "Isolate"],
		["isDiscriminatedUnionNodeAnd", "Enum"],
		["isDiscriminatedUnionNodeAnd", "Isolate"],
		["isLazyNode", "Enum"],
		["isLazyNode", "Isolate"],
		["isLazyNodeAnd", "Enum"],
		["isLazyNodeAnd", "Isolate"],
		["isTransformNode", "Enum"],
		["isTransformNode", "Isolate"],
		["isTransformNodeAnd", "Enum"],
		["isTransformNodeAnd", "Isolate"],
		["isPipeNode", "Enum"],
		["isPipeNode", "Isolate"],
		["isPipeNodeAnd", "Enum"],
		["isPipeNodeAnd", "Isolate"],
		["isReadonlyNode", "Enum"],
		["isReadonlyNode", "Isolate"],
		["isReadonlyNodeAnd", "Enum"],
		["isReadonlyNodeAnd", "Isolate"],
		["isCustomNode", "Enum"],
		["isCustomNode", "Isolate"],
		["isCustomNodeAnd", "Enum"],
		["isCustomNodeAnd", "Isolate"],
	].map(([publicType = "", privateType = ""]) => {
		return privateTypeRef(
			"schema/src/node/mini/predicates.ts",
			publicType,
			privateType,
		);
	}),
	privateTypeRef("schema/src/core/mini/schema.ts", "Parser", "Result"),
	privateTypeRef("schema/src/core/mini/schema.ts", "Schema", "Struct"),
	privateTypeRef("schema/src/core/mini/guard.ts", "is", "PanicBoundary"),
	privateTypeRef(
		"schema/src/core/mini/schema.ts",
		'ParseOptions["panics"]',
		"PanicBoundary",
	),
	...["parse", "Runner"].flatMap((publicType) => {
		return ["Outcome", "Vow", "Result"].map((privateType) => {
			return privateTypeRef(
				"schema/src/core/mini/schema.ts",
				publicType,
				privateType,
			);
		});
	}),
	...["ToStandardSchema", "ToStandardOptions"].map((options) => {
		return privateTypeRef(
			"schema/src/standard/mini/to-standard.ts",
			`${options}["panics"]`,
			"PanicBoundary",
		);
	}),
	...[
		["mini/core.ts", "Variants", "Split"],
		["mini/core.ts", "ParseSyncError", "Enum"],
		["mini/accessors.ts", "parseError", "Option"],
		["main/mod.ts", "ParseSyncError.prototype.parseError", "Option"],
		...["isUnexpectedAsyncParse", "isParseError", "isParseErrorAnd"].flatMap(
			(predicate) => {
				return [
					["mini/predicates.ts", predicate, "Enum"],
					["mini/predicates.ts", predicate, "Isolate"],
				];
			},
		),
		...["Enum", "Isolate"].map((privateType) => {
			return [
				"main/mod.ts",
				"ParseSyncError.prototype.isUnexpectedAsyncParse",
				privateType,
			];
		}),
	].map(([file = "", publicType = "", privateType = ""]) => {
		return privateTypeRef(
			`schema/src/parse-sync-error/${file}`,
			publicType,
			privateType,
		);
	}),
	privateTypeRef("schema/src/core/mini/schema.ts", "parseSync", "Result"),
	privateTypeRef("vow/src/mini/accessors.ts", "value", "Option"),
	privateTypeRef("vow/src/mini/accessors.ts", "poll", "Poll"),
	privateTypeRef("vow/src/mini/core.ts", "Variants", "Split"),
	privateTypeRef("vow/src/mini/core.ts", "Vow", "Enum"),
	...["isResolved", "isResolvedAnd"].flatMap((predicate) => {
		return [
			privateTypeRef("vow/src/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef("vow/src/mini/predicates.ts", predicate, "Isolate"),
		];
	}),
	// @sekhmet/nun (prototype, #113): its enums and views name enum's, option's,
	// result's and lifetime's types, which it doesn't re-export (#11)
	...NUN_PRIVATE_TYPE_REFS.map(([file, publicType, privateType]) => {
		return privateTypeRef(`nun/src/${file}`, publicType, privateType);
	}),
	// @sekhmet/seshat (prototype, #345): its API names enum's Result and
	// Option and primordials' Struct, which it doesn't re-export (#11)
	...SESHAT_PRIVATE_TYPE_REFS.map(([file, publicType, privateType]) => {
		return privateTypeRef(`seshat/src/${file}`, publicType, privateType);
	}),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.value", "Option"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.poll", "Poll"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.isResolved", "Enum"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.isResolved", "Isolate"),
	// The workflow guards narrow to @sekhmet/panic's Panic of
	// @sekhmet/issue's mini Issue<Cause> (#38, #164)
	...(
		[
			["invariant/invariant.ts", "isInvariantPanic"],
			["todo/todo.ts", "isTodoPanic"],
			["todo/todo.ts", "isUnimplementedPanic"],
			["unreachable/unreachable.ts", "isUnreachablePanic"],
		] as const
	).flatMap(([file, guard]) => {
		return [
			privateTypeRef(`workflow/src/${file}`, guard, "Panic"),
			privateTypeRef(`workflow/src/${file}`, guard, "Issue"),
		];
	}),
];

function privateTypeRef(
	file: string,
	publicType: string,
	privateType: string,
): AllowlistEntry {
	return {
		check: "doc-lint",
		file: `packages/${file}`,
		message: `private-type-ref: public type '${publicType}' references private type '${privateType}'`,
		until: "#11",
	};
}
