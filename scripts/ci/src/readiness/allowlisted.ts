import type { AllowlistEntry } from "./allowlist.ts";
import { RATCHETED } from "./ratcheted.ts";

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
		['GuardOptions["recovery"]', "Recovery"],
		['BreakerOptions["panics"]', "PanicBoundary"],
		["Breaker.prototype.guard", "Recovery"],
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
	// Main's joint signatures name @sekhmet/enum/decided's type (#237)
	privateTypeRef(
		"effect/src/effect/main/mod.ts",
		"Effect.prototype.and",
		"Decided",
	),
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
	privateTypeRef("issue/src/attempt/mini/core.ts", "Variants", "Split"),
	privateTypeRef("issue/src/attempt/mini/core.ts", "Attempt", "Enum"),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "residue", "Option"),
	privateTypeRef(
		"issue/src/attempt/mini/accessors.ts",
		"alreadyHandled",
		"Option",
	),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "handled", "Option"),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "failed", "Option"),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "toResult", "Result"),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "panicked", "Option"),
	privateTypeRef("issue/src/attempt/mini/accessors.ts", "toOutcome", "Outcome"),
	...[
		"isAlreadyHandled",
		"isAlreadyHandledAnd",
		"isHandled",
		"isHandledAnd",
		"isFailed",
		"isFailedAnd",
		"isResolved",
		"isResolvedAnd",
		"isPanicked",
		"isPanickedAnd",
	].flatMap((predicate) => {
		return [
			privateTypeRef("issue/src/attempt/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef(
				"issue/src/attempt/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...(
		[
			["Attempt.prototype.residue", "Option"],
			["Attempt.prototype.toResult", "Result"],
			["Attempt.prototype.toOutcome", "Outcome"],
			["Attempt.prototype.isAlreadyHandled", "Enum"],
			["Attempt.prototype.isAlreadyHandled", "Isolate"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"issue/src/attempt/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	privateTypeRef("issue/src/issue/mini/core.ts", "Issue", "Struct"),
	privateTypeRef("issue/src/issue/mini/accessors.ts", "unhandled", "Option"),
	privateTypeRef("issue/src/issue/mini/accessors.ts", "handled", "Option"),
	privateTypeRef("issue/src/issue/mini/handling.ts", "attempt", "Vow"),
	privateTypeRef(
		"issue/src/issue/mini/handling.ts",
		'RecoverWithOptions["result"]',
		"Result",
	),
	privateTypeRef("issue/src/issue/mini/handling.ts", "recoverWith", "Outcome"),
	privateTypeRef("issue/src/issue/mini/handling.ts", "recoverWith", "Vow"),
	privateTypeRef("issue/src/issue/mini/transform.ts", "toResult", "Result"),
	...(
		[
			["Issue.prototype.unhandled", "Option"],
			["Issue.prototype.attempt", "Vow"],
			["Issue.prototype.toResult", "Result"],
			["recoverWith", "Outcome"],
			["recoverWith", "Vow"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"issue/src/issue/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...["Struct", "Vow", "Outcome"].map((privateType) => {
		return privateTypeRef(
			"issue/src/recovery/mini/core.ts",
			"Recovery",
			privateType,
		);
	}),
	privateTypeRef("issue/src/recovery/mini/core.ts", "run", "Vow"),
	privateTypeRef("issue/src/recovery/mini/core.ts", "run", "Outcome"),
	privateTypeRef("issue/src/recovery/mini/core.ts", "sync", "Result"),
	privateTypeRef(
		"issue/src/recovery/mini/promise.ts",
		'FromPromiseOptions["panics"]',
		"PanicBoundary",
	),
	privateTypeRef("issue/src/recovery/mini/transform.ts", "andThen", "Vow"),
	privateTypeRef("issue/src/recovery/mini/transform.ts", "andThen", "Outcome"),
	...(
		[
			["Recovery.prototype.run", "Vow"],
			["Recovery.prototype.run", "Outcome"],
			["Recovery.prototype.andThen", "Outcome"],
			["Recovery.prototype.andThen", "Vow"],
			["sync", "Result"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"issue/src/recovery/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	privateTypeRef("issue/src/state/mini/core.ts", "Variants", "Split"),
	privateTypeRef("issue/src/state/mini/core.ts", "IssueState", "Enum"),
	privateTypeRef("issue/src/state/mini/accessors.ts", "unhandled", "Option"),
	privateTypeRef("issue/src/state/mini/accessors.ts", "handled", "Option"),
	privateTypeRef(
		"issue/src/state/main/mod.ts",
		"IssueState.prototype.unhandled",
		"Option",
	),
	...["isUnhandled", "isUnhandledAnd", "isHandled", "isHandledAnd"].flatMap(
		(predicate) => {
			return [
				privateTypeRef("issue/src/state/mini/predicates.ts", predicate, "Enum"),
				privateTypeRef(
					"issue/src/state/mini/predicates.ts",
					predicate,
					"Isolate",
				),
			];
		},
	),
	...["Enum", "Isolate"].map((privateType) => {
		return privateTypeRef(
			"issue/src/state/main/mod.ts",
			"IssueState.prototype.isUnhandled",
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
			'SetupTeardownFailure["init"]': ["Panic"],
			isSetupTeardownPanic: ["Panic"],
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
	privateTypeRef(
		"machine/src/machine.ts",
		'MachineOptions["panics"]',
		"PanicBoundary",
	),
	...["Outcome", "Vow"].map((privateType) => {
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
	...[
		"isOk",
		"isOkAnd",
		"isErr",
		"isErrAnd",
		"isPanicked",
		"isPanickedAnd",
	].flatMap((predicate) => {
		return [
			privateTypeRef("panic/src/outcome/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef(
				"panic/src/outcome/mini/predicates.ts",
				predicate,
				"Isolate",
			),
		];
	}),
	...["ok", "err", "transpose"].map((name) => {
		return privateTypeRef(
			"panic/src/outcome/mini/combinators.ts",
			name,
			"Option",
		);
	}),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"flattenResult",
		"Either",
	),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"flattenResult",
		"Result",
	),
	privateTypeRef(
		"panic/src/outcome/mini/combinators.ts",
		"flattenEither",
		"Either",
	),
	...[
		"fromResult",
		"intoResult",
		"panicResult",
		"intoNested",
		"fromCaught",
	].map((name) => {
		return privateTypeRef("panic/src/outcome/mini/convert.ts", name, "Result");
	}),
	privateTypeRef("panic/src/outcome/mini/panic.ts", "panicked", "Option"),
	privateTypeRef("panic/src/outcome/mini/panic.ts", "recover", "Result"),
	privateTypeRef("panic/src/outcome/mini/panic.ts", "recover", "Either"),
	privateTypeRef("panic/src/outcome/mini/panic.ts", "resume", "Result"),
	...(
		[
			["Outcome.prototype.isOk", "Enum"],
			["Outcome.prototype.isOk", "Isolate"],
			["Outcome.prototype.ok", "Option"],
			// Its joint signatures name @sekhmet/enum/decided's type (#237)
			["Outcome.prototype.and", "Decided"],
			["Outcome.prototype.transpose", "Option"],
			["Outcome.prototype.flattenResult", "Either"],
			["Outcome.prototype.flattenResult", "Result"],
			["Outcome.prototype.intoResult", "Result"],
			["fromResult", "Result"],
		] as const
	).map(([publicType, privateType]) => {
		return privateTypeRef(
			"panic/src/outcome/main/mod.ts",
			publicType,
			privateType,
		);
	}),
	...["Outcome", "Vow"].map((privateType) => {
		return privateTypeRef(
			"schema/src/core/main/mod.ts",
			"Schema.prototype.parse",
			privateType,
		);
	}),
	privateTypeRef(
		"schema/src/core/main/mod.ts",
		"Schema.prototype.parseSync",
		"Result",
	),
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
		return ["Outcome", "Vow"].map((privateType) => {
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
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.value", "Option"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.poll", "Poll"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.isResolved", "Enum"),
	privateTypeRef("vow/src/main/mod.ts", "Vow.prototype.isResolved", "Isolate"),
	// The workflow guards narrow to @sekhmet/panic's Panic<Cause> (#38)
	privateTypeRef(
		"workflow/src/invariant/invariant.ts",
		"isInvariantPanic",
		"Panic",
	),
	privateTypeRef("workflow/src/todo/todo.ts", "isTodoPanic", "Panic"),
	privateTypeRef("workflow/src/todo/todo.ts", "isUnimplementedPanic", "Panic"),
	privateTypeRef(
		"workflow/src/unreachable/unreachable.ts",
		"isUnreachablePanic",
		"Panic",
	),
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
