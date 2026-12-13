/**
 * Exercises `@sekhmet/workflow`: each helper panics through a panic runtime,
 * whose boundary settles sync work at once, and its info accessor reads the
 * payload, through the root and the subpaths. It is a panic to
 * `@sekhmet/primordials/panic`'s `Panic` too, whichever copy that is.
 * The 0.2.0 checks `defined`, `satisfies` and `invariantEqual` pass on good
 * values and panic with their own `check.kind` on bad ones. Since 0.4.0 each
 * panic's cause is an `@sekhmet/issue` issue whose code names the helper, the
 * panic is named after it. Since 0.5.0 the info accessors (`todoInfo` and the
 * rest) recognize it by that code and hand out its info as a main `Option`.
 *
 * @module
 */

import { expectReady } from "@sekhmet/enum/poll/mini";
import { readIssue } from "@sekhmet/issue/issue/mini";
import { code } from "@sekhmet/issue/issue/mini/accessors";
import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome/mini/core";
import { unwrapPanicked } from "@sekhmet/panic/outcome/mini/panic";
import { isOk } from "@sekhmet/panic/outcome/mini/predicates";
import { unwrap } from "@sekhmet/panic/outcome/mini/unwrap";
import { Panic as PrimordialsPanic } from "@sekhmet/primordials/panic";
import { poll } from "@sekhmet/vow/mini";
import { todo, todoInfo } from "@sekhmet/workflow";
import { invariant, invariantInfo } from "@sekhmet/workflow/invariant";
import { defined } from "@sekhmet/workflow/invariant/defined";
import { invariantEqual } from "@sekhmet/workflow/invariant/invariant-equal";
import { satisfies } from "@sekhmet/workflow/invariant/satisfies";
import { unimplemented, unimplementedInfo } from "@sekhmet/workflow/todo";
import {
	unreachable,
	unreachableInfo,
} from "@sekhmet/workflow/unreachable/unreachable";
import { expectEqual } from "../check.ts";

function checkKind(payload: unknown): string | undefined {
	return invariantInfo(payload).mapOr(undefined, (info) => info.check.kind);
}

function causeCode(payload: unknown): string | undefined {
	if (!(payload instanceof Error)) return undefined;
	const cause = readIssue(payload.cause);
	return cause === undefined ? undefined : code(cause);
}

function exerciseChecks(): void {
	const runtime = definePanicRuntime();
	// Sync work settles the boundary's vow before catchUnwind returns
	const catchNow = <T>(work: () => T): Outcome<T> => {
		return expectReady(poll(runtime.catchUnwind(work)), "sync work");
	};
	runtime.setHook(() => {});
	const absent: string | null = JSON.parse("null");
	expectEqual({
		label: "defined returns a present value and keeps 0",
		actual: unwrap(
			catchNow(() => {
				return [
					defined("Ada", { expectedBehavior: "a name is set" }),
					defined(0, { expectedBehavior: "a count is set" }),
				];
			}),
		),
		expected: ["Ada", 0],
	});
	const fromDefined = unwrapPanicked(
		catchNow(() => {
			return defined(absent, { expectedBehavior: "a name is set" });
		}),
	);

	const isEven = (n: number): boolean => {
		return n % 2 === 0;
	};
	expectEqual({
		label: "satisfies returns an accepted value",
		actual: unwrap(
			catchNow(() => {
				return satisfies(4, { predicate: isEven, expectedBehavior: "even" });
			}),
		),
		expected: 4,
	});
	const fromSatisfies = unwrapPanicked(
		catchNow(() => {
			return satisfies(3, { predicate: isEven, expectedBehavior: "even" });
		}),
	);

	const passedEqual = catchNow(() => {
		invariantEqual({
			actual: Number.NaN,
			expected: Number.NaN,
			expectedBehavior: "NaN is itself by Object.is",
		});
	});
	const fromEqual = unwrapPanicked(
		catchNow(() => {
			invariantEqual({ actual: 1, expected: 2, expectedBehavior: "1 is 2" });
		}),
	);
	expectEqual({
		label: "each check panics with its own kind",
		actual: [
			isOk(passedEqual),
			checkKind(fromDefined),
			checkKind(fromSatisfies),
			checkKind(fromEqual),
		],
		expected: [true, "defined", "satisfies", "equal"],
	});
}

/** Runs the exercise. */
export function exercise(): void {
	const runtime = definePanicRuntime();
	// Sync work settles the boundary's vow before catchUnwind returns
	const catchNow = <T>(work: () => T): Outcome<T> => {
		return expectReady(poll(runtime.catchUnwind(work)), "sync work");
	};
	const reported: string[] = [];
	runtime.setHook(({ payload }) => {
		reported.push(payload instanceof Error ? payload.name : "?");
	});

	const fromTodo = unwrapPanicked(
		catchNow(() => {
			return todo({
				description: "export to CSV",
				subtasks: [{ description: "escape quotes", complete: true }],
			});
		}),
	);
	expectEqual({
		label: "todo panics with its checklist",
		actual: [
			todoInfo(fromTodo).isSome(),
			fromTodo instanceof PrimordialsPanic,
			fromTodo instanceof Error ? fromTodo.message : undefined,
		],
		expected: [
			true,
			true,
			"a code path that is not implemented yet was executed\nTodo: export to CSV\n  - [x] escape quotes",
		],
	});

	const fromUnimplemented = unwrapPanicked(catchNow(() => unimplemented()));
	const cyclic: Record<string, unknown> = { big: 1n };
	cyclic.self = cyclic;
	const untyped = JSON.parse("null") ?? cyclic;
	const fromUnreachable = unwrapPanicked(
		catchNow(() => {
			const flag: true = untyped;
			if (flag === true) return;
			unreachable({ value: flag });
		}),
	);
	const fromInvariant = unwrapPanicked(
		catchNow(() => {
			invariant(false, { expectedBehavior: "false should be true" });
		}),
	);
	expectEqual({
		label: "each info accessor reads its own helper's panic",
		actual: [
			unimplementedInfo(fromUnimplemented).isSome(),
			unreachableInfo(fromUnreachable).isSome(),
			invariantInfo(fromInvariant).isSome(),
			todoInfo(fromInvariant).isSome(),
		],
		expected: [true, true, true, false],
	});
	expectEqual({
		label: "each panic's cause is an issue with its helper's code",
		actual: [fromTodo, fromUnimplemented, fromUnreachable, fromInvariant].map(
			causeCode,
		),
		expected: [
			"workflow/Todo",
			"workflow/Unimplemented",
			"workflow/Unreachable",
			"workflow/Invariant",
		],
	});
	expectEqual({
		label: "unreachable renders a cyclic BigInt value",
		actual:
			fromUnreachable instanceof Error
				? fromUnreachable.message.split("\n")[1]
				: undefined,
		expected: "Impossible value: { big: 1n, self: [Circular] }",
	});
	expectEqual({
		label: "the hook saw every panic by name",
		actual: reported,
		expected: [
			"Panic (workflow/Todo)",
			"Panic (workflow/Unimplemented)",
			"Panic (workflow/Unreachable)",
			"Panic (workflow/Invariant)",
		],
	});

	exerciseChecks();
}
