import type { AllowlistEntry } from "./allowlist.ts";

/**
 * Readiness failures known on `main` that wait on tracked work. Each entry
 * names its issue; remove it when the issue lands (a stale entry fails the
 * gate). Never add an entry to get a new failure past the gate.
 */
export const ALLOWLIST: readonly AllowlistEntry[] = [
	// Cross-package types (Struct, Enum, Split, Result) in public signatures
	// that the package does not re-export; how to resolve them is undecided
	...collectionsTypeRefs(),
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
	privateTypeRef(
		"effect/src/continuation/continuation.ts",
		"ContinuationVariants",
		"Split",
	),
	privateTypeRef(
		"effect/src/continuation/continuation.ts",
		"Continuation",
		"Enum",
	),
	privateTypeRef(
		"effect/src/effect/mini/effect.ts",
		"EffectErrorVariants",
		"Split",
	),
	privateTypeRef("effect/src/effect/mini/effect.ts", "EffectError", "Enum"),
	privateTypeRef("effect/src/effect/mini/effect.ts", "EffectResult", "Result"),
	privateTypeRef("effect/src/effect/mini/effect.ts", "Effect", "Struct"),
	privateTypeRef(
		"effect/src/fiber/mini/fiber-error.ts",
		"FiberErrorVariants",
		"Split",
	),
	privateTypeRef("effect/src/fiber/mini/fiber-error.ts", "FiberError", "Enum"),
	privateTypeRef(
		"effect/src/fiber/mini/fiber-error.ts",
		"FiberResult",
		"Result",
	),
	privateTypeRef(
		"effect/src/fiber/mini/fiber.ts",
		"FiberStateVariants",
		"Split",
	),
	privateTypeRef("effect/src/fiber/mini/fiber.ts", "FiberState", "Enum"),
	privateTypeRef("effect/src/fiber/mini/fiber.ts", "Fiber", "Struct"),
	privateTypeRef("effect/src/runtime/runtime.ts", "Runtime", "Struct"),
	privateTypeRef("effect/src/runtime/runtime.ts", "ExecutionContext", "Struct"),
	privateTypeRef(
		"effect/src/scheduler/scheduler.ts",
		"SchedulerStateVariants",
		"Split",
	),
	privateTypeRef("effect/src/scheduler/scheduler.ts", "SchedulerState", "Enum"),
	privateTypeRef("enum/src/core/mini/core.ts", "Enum", "Struct"),
	privateTypeRef("job/src/event.ts", "JobEvent", "Enum"),
	privateTypeRef("job/src/graph-error.ts", "GraphError", "Enum"),
	privateTypeRef("job/src/job.ts", "Job", "Struct"),
	privateTypeRef("job/src/need.ts", "Need", "Struct"),
	privateTypeRef("job/src/need.ts", "Field", "Struct"),
	privateTypeRef("job/src/end/mini/core.ts", "JobEnd", "Enum"),
	privateTypeRef("job/src/end/mini/accessors.ts", "value", "Option"),
	privateTypeRef("job/src/end/mini/accessors.ts", "error", "Option"),
	privateTypeRef("job/src/end/mini/accessors.ts", "blockedBy", "Option"),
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
	privateTypeRef("job/src/end/main/mod.ts", "JobEnd.prototype.value", "Option"),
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
	privateTypeRef(
		"job/src/end/main/mod.ts",
		"JobEnd.prototype.catchFailure",
		"Result",
	),
	privateTypeRef("job/src/plan.ts", "planJobs", "Result"),
	privateTypeRef("job/src/run.ts", "runJobs", "Result"),
	privateTypeRef("lifetime/src/adoption.ts", "Variants", "Split"),
	privateTypeRef("lifetime/src/adoption.ts", "Adoption", "Enum"),
	privateTypeRef(
		"lifetime/src/lifetime.ts",
		"Lifetime.prototype.ending",
		"DispatchSignal",
	),
	privateTypeRef(
		"lifetime/src/lifetime.ts",
		"Lifetime.prototype.value",
		"Option",
	),
	privateTypeRef(
		"lifetime/src/lifetime.ts",
		"Lifetime.prototype.endWhen",
		"Unsubscribe",
	),
	privateTypeRef("lifetime/src/phase.ts", 'EndFailure["panics"]', "Panic"),
	privateTypeRef("lifetime/src/phase.ts", "EndReport", "Result"),
	privateTypeRef("lifetime/src/phase.ts", "Variants", "Split"),
	privateTypeRef("lifetime/src/phase.ts", "Phase", "Enum"),
	...["Split", "Unsubscribe", "Vow", "Result", "Panic"].map((privateType) => {
		return privateTypeRef(
			"lifetime/src/registration.ts",
			"Variants",
			privateType,
		);
	}),
	privateTypeRef("lifetime/src/registration.ts", "Registration", "Enum"),
	privateTypeRef("lifetime/src/resource.ts", "Variants", "Split"),
	privateTypeRef("lifetime/src/resource.ts", "Variants", "Panic"),
	privateTypeRef("lifetime/src/resource.ts", "SetupEnd", "Enum"),
	privateTypeRef(
		"lifetime/src/resource.ts",
		'SetupTeardownFailure["init"]',
		"Panic",
	),
	privateTypeRef("lifetime/src/resource.ts", "isSetupTeardownPanic", "Panic"),
	...["Vow", "Outcome", "PanicBoundary"].map((privateType) => {
		return privateTypeRef(
			"lifetime/src/resource.ts",
			"Resource.prototype.start",
			privateType,
		);
	}),
	privateTypeRef(
		"panic/src/mini/runtime.ts",
		'PanicRuntime["catchUnwind"]',
		"Vow",
	),
	privateTypeRef("panic/src/outcome/mini/core.ts", "Variants", "Split"),
	privateTypeRef("panic/src/outcome/mini/core.ts", "Outcome", "Enum"),
	...[
		"isOk",
		"isOkAnd",
		"isErr",
		"isErrAnd",
		"isPanicked",
		"isPanicAnd",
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
	privateTypeRef(
		"schema/src/core/mini/issue.ts",
		"SchemaIssueVariants",
		"Split",
	),
	privateTypeRef("schema/src/core/mini/issue.ts", "SchemaIssue", "Enum"),
	privateTypeRef("schema/src/core/mini/annotation.ts", "annotation", "Option"),
	privateTypeRef("schema/src/core/mini/issues.ts", "Issues", "Struct"),
	privateTypeRef("schema/src/core/mini/node.ts", "SchemaNode", "Enum"),
	privateTypeRef("schema/src/core/mini/node.ts", "customData", "Option"),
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
	privateTypeRef(
		"schema/src/core/mini/schema.ts",
		"ParseSyncErrorVariants",
		"Split",
	),
	privateTypeRef("schema/src/core/mini/schema.ts", "ParseSyncError", "Enum"),
	privateTypeRef("schema/src/core/mini/schema.ts", "parseSync", "Result"),
	privateTypeRef("vow/src/mini/accessors.ts", "value", "Option"),
	privateTypeRef("vow/src/mini/accessors.ts", "poll", "Poll"),
	privateTypeRef("vow/src/mini/core.ts", "Variants", "Split"),
	privateTypeRef("vow/src/mini/core.ts", "Vow", "Enum"),
	...["isResolved", "isPending"].flatMap((predicate) => {
		return [
			privateTypeRef("vow/src/mini/predicates.ts", predicate, "Enum"),
			privateTypeRef("vow/src/mini/predicates.ts", predicate, "Isolate"),
		];
	}),
	// @sekhmet/sync (prototype): the same cross-package types (#11)
	...(
		[
			["acquisition/main/mod.ts", "Acquisition.prototype.acquired", "Option"],
			["acquisition/main/mod.ts", "Acquisition.prototype.isAcquired", "Enum"],
			[
				"acquisition/main/mod.ts",
				"Acquisition.prototype.isAcquired",
				"Isolate",
			],
			["acquisition/mini/accessors.ts", "acquired", "Option"],
			["acquisition/mini/accessors.ts", "cancelled", "Option"],
			["acquisition/mini/core.ts", "Acquisition", "Enum"],
			["acquisition/mini/core.ts", "Variants", "Split"],
			["acquisition/mini/predicates.ts", "isAcquired", "Enum"],
			["acquisition/mini/predicates.ts", "isAcquired", "Isolate"],
			["acquisition/mini/predicates.ts", "isCancelled", "Enum"],
			["acquisition/mini/predicates.ts", "isCancelled", "Isolate"],
			["checkout/main/mod.ts", "CheckedOut", "Lifetime"],
			["checkout/main/mod.ts", "Checkout.prototype.checkedOut", "Lifetime"],
			["checkout/main/mod.ts", "Checkout.prototype.checkedOut", "Option"],
			["checkout/main/mod.ts", "Checkout.prototype.isCheckedOut", "Enum"],
			["checkout/main/mod.ts", "Checkout.prototype.isCheckedOut", "Isolate"],
			["checkout/mini/accessors.ts", "cancelled", "Option"],
			["checkout/mini/accessors.ts", "checkedOut", "Lifetime"],
			["checkout/mini/accessors.ts", "checkedOut", "Option"],
			["checkout/mini/accessors.ts", "panicked", "Option"],
			["checkout/mini/accessors.ts", "refused", "Option"],
			["checkout/mini/core.ts", "CheckedOut", "Lifetime"],
			["checkout/mini/core.ts", "Checkout", "Enum"],
			["checkout/mini/core.ts", "Variants", "Lifetime"],
			["checkout/mini/core.ts", "Variants", "Split"],
			["checkout/mini/predicates.ts", "isCancelled", "Enum"],
			["checkout/mini/predicates.ts", "isCancelled", "Isolate"],
			["checkout/mini/predicates.ts", "isCheckedOut", "Enum"],
			["checkout/mini/predicates.ts", "isCheckedOut", "Isolate"],
			["checkout/mini/predicates.ts", "isPanicked", "Enum"],
			["checkout/mini/predicates.ts", "isPanicked", "Isolate"],
			["checkout/mini/predicates.ts", "isRefused", "Enum"],
			["checkout/mini/predicates.ts", "isRefused", "Isolate"],
			["checkout/mini/unwrap.ts", "expectCheckedOut", "Lifetime"],
			["checkout/mini/unwrap.ts", "unwrapCheckedOut", "Lifetime"],
			["permit.ts", "Permit", "Lifetime"],
			["pool.ts", "Pool.prototype.checkout", "DispatchSignal"],
			["pool.ts", "Pool.prototype.checkout", "Vow"],
			["pool.ts", "Pool.prototype.lifetime", "Lifetime"],
			["semaphore.ts", "Semaphore.prototype.acquire", "DispatchSignal"],
			["semaphore.ts", "Semaphore.prototype.acquire", "Vow"],
			["semaphore.ts", "Semaphore.prototype.tryAcquire", "Option"],
		] as const
	).map(([file, publicType, privateType]) => {
		return privateTypeRef(`sync/src/${file}`, publicType, privateType);
	}),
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

/**
 * `@sekhmet/collections`' cross-package types (`Struct`, `Enum`, `Split`,
 * `Isolate`, `Option`, `Result`, `Ordering`), by file: the same class of
 * failure as the rest of #11.
 */
function collectionsTypeRefs(): AllowlistEntry[] {
	const byFile: Record<string, readonly (readonly [string, string])[]> = {
		"dict/main/mod.ts": [["Dict.prototype.get", "Option"]],
		"dict/mini/access.ts": [["get", "Option"]],
		"dict/mini/core.ts": [["Dict", "Struct"]],
		"dict/mini/mutation.ts": [
			["insert", "Option"],
			["remove", "Option"],
		],
		"entry/main/mod.ts": [
			["Entry.prototype.isOccupied", "Enum"],
			["Entry.prototype.isOccupied", "Isolate"],
			["Entry.prototype.value", "Option"],
		],
		"entry/mini/accessors.ts": [["value", "Option"]],
		"entry/mini/core.ts": [
			["Entry", "Enum"],
			["Variants", "Split"],
		],
		"entry/mini/mutation.ts": [
			["insert", "Option"],
			["remove", "Option"],
		],
		"entry/mini/predicates.ts": [
			"isOccupied",
			"isOccupiedAnd",
			"isVacant",
			"isVacantAnd",
		].flatMap((predicate) => {
			return [
				[predicate, "Enum"],
				[predicate, "Isolate"],
			] as const;
		}),
		"list-error/main/mod.ts": [
			["ListError.prototype.isOutOfBounds", "Enum"],
			["ListError.prototype.isOutOfBounds", "Isolate"],
			["ListError.prototype.outOfBounds", "Option"],
		],
		"list-error/mini/accessors.ts": [
			["full", "Option"],
			["outOfBounds", "Option"],
		],
		"list-error/mini/core.ts": [
			["ListError", "Enum"],
			["Variants", "Split"],
		],
		"list-error/mini/predicates.ts": [
			"isFull",
			"isFullAnd",
			"isOutOfBounds",
			"isOutOfBoundsAnd",
		].flatMap((predicate) => {
			return [
				[predicate, "Enum"],
				[predicate, "Isolate"],
			] as const;
		}),
		"list/main/mod.ts": [
			["List.prototype.get", "Option"],
			["List.prototype.push", "Result"],
		],
		"list/mini/access.ts": [
			["first", "Option"],
			["get", "Option"],
			["last", "Option"],
		],
		"list/mini/core.ts": [["List", "Struct"]],
		"list/mini/mutation.ts": [
			["pop", "Option"],
			["push", "Result"],
			["set", "Result"],
			["shift", "Option"],
		],
		"list/mini/search.ts": [
			['BinarySearchOptions["compare"]', "Ordering"],
			["binarySearch", "Result"],
			["find", "Option"],
			["position", "Option"],
		],
	};
	return Object.entries(byFile).flatMap(([file, refs]) => {
		return refs.map(([publicType, privateType]) => {
			return privateTypeRef(`collections/src/${file}`, publicType, privateType);
		});
	});
}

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
