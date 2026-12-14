/**
 * How a transaction's failure panics are read: `rollbackFailedInfo`,
 * `commitHooksThrewInfo` and `settleHooksThrewInfo` hand out the info of their own panic as a main
 * `Some`, from this copy's issue or another's, and `None` for anything else,
 * never throwing however hostile the value.
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Aborted } from "../rollback-reason/main/mod.ts";
import {
	type CommitHooksThrewInfo,
	commitHooksThrewInfo,
	type RollbackFailedInfo,
	rollbackFailedInfo,
	type SettleHooksThrewInfo,
	settleHooksThrewInfo,
} from "./failures.ts";

/** The code of a failed rollback's issue. */
const ROLLBACK_FAILED = "seshat/RollbackFailed";

/** The code of several throwing commit hooks' issue. */
const COMMIT_HOOKS_THREW = "seshat/CommitHooksThrew";

/** The code of throwing settle hooks' issue. */
const SETTLE_HOOKS_THREW = "seshat/SettleHooksThrew";

/** The key every copy of primordials stores a struct's params under. */
const STRUCT_KEY = Symbol.for("@sekhmet/struct@1");

/** A `Panic` whose cause is an issue coded `code` holding `value`. */
function panicOf({
	code,
	value,
}: {
	code: string;
	value: unknown;
}): Panic<unknown> {
	return new Panic({ message: "", cause: issue({ code, message: "", value }) });
}

/** What each accessor finds in `thrown`: whether it is `Some`, in order. */
function verdictsOf(thrown: unknown): readonly boolean[] {
	return [
		rollbackFailedInfo(thrown).isSome(),
		commitHooksThrewInfo(thrown).isSome(),
		settleHooksThrewInfo(thrown).isSome(),
	];
}

Deno.test("each accessor hands out its own panic's info as a main Some", () => {
	// Given: a failed rollback's panic, and throwing commit and settle hooks' panics
	const rollback: RollbackFailedInfo = {
		reason: Aborted("abandoned"),
		failures: [new Error("restore failed")],
	};
	const hooks: CommitHooksThrewInfo = { thrown: [1, 2] };
	const settles: SettleHooksThrewInfo = { thrown: [3], replaced: Some(4) };
	const rollbackPanic = panicOf({ code: ROLLBACK_FAILED, value: rollback });
	const hooksPanic = panicOf({ code: COMMIT_HOOKS_THREW, value: hooks });
	const settlesPanic = panicOf({ code: SETTLE_HOOKS_THREW, value: settles });

	// When: reading each with both accessors
	const read = [
		rollbackFailedInfo(rollbackPanic),
		commitHooksThrewInfo(rollbackPanic),
		commitHooksThrewInfo(hooksPanic),
		rollbackFailedInfo(hooksPanic),
		settleHooksThrewInfo(settlesPanic),
		commitHooksThrewInfo(settlesPanic),
		settleHooksThrewInfo(hooksPanic),
	];

	// Then: each finds only its own info, typed as a main Option of it
	assertType<
		IsExact<ReturnType<typeof rollbackFailedInfo>, Option<RollbackFailedInfo>>
	>(true);

	assertType<
		IsExact<
			ReturnType<typeof settleHooksThrewInfo>,
			Option<SettleHooksThrewInfo>
		>
	>(true);

	assertEquals(
		read,
		[
			Some(rollback),
			None(),
			Some(hooks),
			None(),
			Some(settles),
			None(),
			None(),
		],
		"each accessor should find its own info, and None in the other's panic",
	);

	assertStrictEquals(
		rollbackFailedInfo(rollbackPanic).unwrap(),
		rollback,
		"the info should be the issue's value itself",
	);
});

Deno.test("an accessor reads a panic whose cause is another copy's issue", () => {
	// Given: Panics whose causes have an issue's shape under the shared struct
	// key, as an issue built by a second copy of @sekhmet/issue does
	const info: CommitHooksThrewInfo = { thrown: ["first", "second"] };
	const otherCopys = new Panic({
		message: "",
		cause: {
			[STRUCT_KEY]: { code: COMMIT_HOOKS_THREW, message: "", value: info },
		},
	});

	const settles: SettleHooksThrewInfo = { thrown: ["hook"], replaced: None() };
	const otherCopysSettle = new Panic({
		message: "",
		cause: {
			[STRUCT_KEY]: { code: SETTLE_HOOKS_THREW, message: "", value: settles },
		},
	});

	// When: reading their info
	const read = commitHooksThrewInfo(otherCopys);
	const readSettle = settleHooksThrewInfo(otherCopysSettle);

	// Then: each is Some of that very record
	assertEquals(
		read,
		Some(info),
		"commitHooksThrewInfo should read another copy's issue",
	);

	assertEquals(
		readSettle,
		Some(settles),
		"settleHooksThrewInfo should read another copy's issue",
	);
});

Deno.test("the accessors are None for anything else, and never throw", () => {
	// Given: values that are no failure panic, some of them hostile: a value
	// that isn't a Panic, a Panic of another code, a Panic whose cause is no
	// issue, values of the wrong shape, and causes whose reads throw
	const boom = (): never => {
		throw new Error("caller code ran");
	};
	class ThrowingCause extends Panic<unknown> {
		override get cause(): never {
			return boom();
		}
	}
	const values: unknown[] = [
		undefined,
		ROLLBACK_FAILED,
		issue({ code: ROLLBACK_FAILED, message: "", value: null }),
		panicOf({ code: "seshat/AsyncBody", value: { thrown: [] } }),
		new Panic({ message: "", cause: { code: COMMIT_HOOKS_THREW, thrown: [] } }),
		panicOf({
			code: ROLLBACK_FAILED,
			value: { reason: "abandoned", failures: [] },
		}),
		panicOf({ code: COMMIT_HOOKS_THREW, value: { thrown: "both" } }),
		panicOf({
			code: SETTLE_HOOKS_THREW,
			value: { thrown: [], replaced: null },
		}),
		new Panic({ message: "", cause: new Error(SETTLE_HOOKS_THREW) }),
		panicOf({ code: COMMIT_HOOKS_THREW, value: new Proxy({}, { get: boom }) }),
		new ThrowingCause({ message: "", cause: null }),
	];

	// When: reading every value with every accessor
	const verdicts = values.map(verdictsOf);

	// Then: every one is None, and none threw
	assertEquals(
		verdicts,
		values.map(() => [false, false, false]),
		"every accessor should be None for each value, without throwing",
	);
});
