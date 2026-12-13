/**
 * How a transaction's failure panics are read: `rollbackFailedInfo` and
 * `commitHooksThrewInfo` hand out the info of their own panic as a main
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
} from "./failures.ts";

/** The code of a failed rollback's issue. */
const ROLLBACK_FAILED = "seshat/RollbackFailed";

/** The code of several throwing commit hooks' issue. */
const COMMIT_HOOKS_THREW = "seshat/CommitHooksThrew";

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
	];
}

Deno.test("each accessor hands out its own panic's info as a main Some", () => {
	// Given: a failed rollback's panic and several throwing hooks' panic
	const rollback: RollbackFailedInfo = {
		reason: Aborted("abandoned"),
		failures: [new Error("restore failed")],
	};
	const hooks: CommitHooksThrewInfo = { thrown: [1, 2] };
	const rollbackPanic = panicOf({ code: ROLLBACK_FAILED, value: rollback });
	const hooksPanic = panicOf({ code: COMMIT_HOOKS_THREW, value: hooks });

	// When: reading each with both accessors
	const read = [
		rollbackFailedInfo(rollbackPanic),
		commitHooksThrewInfo(rollbackPanic),
		commitHooksThrewInfo(hooksPanic),
		rollbackFailedInfo(hooksPanic),
	];

	// Then: each finds only its own info, typed as a main Option of it
	assertType<
		IsExact<ReturnType<typeof rollbackFailedInfo>, Option<RollbackFailedInfo>>
	>(true);

	assertEquals(
		read,
		[Some(rollback), None(), Some(hooks), None()],
		"each accessor should find its own info, and None in the other's panic",
	);

	assertStrictEquals(
		rollbackFailedInfo(rollbackPanic).unwrap(),
		rollback,
		"the info should be the issue's value itself",
	);
});

Deno.test("an accessor reads a panic whose cause is another copy's issue", () => {
	// Given: a Panic whose cause has an issue's shape under the shared struct
	// key, as an issue built by a second copy of @sekhmet/issue does
	const info: CommitHooksThrewInfo = { thrown: ["first", "second"] };
	const otherCopys = new Panic({
		message: "",
		cause: {
			[STRUCT_KEY]: { code: COMMIT_HOOKS_THREW, message: "", value: info },
		},
	});

	// When: reading its info
	const read = commitHooksThrewInfo(otherCopys);

	// Then: it is Some of that very record
	assertEquals(
		read,
		Some(info),
		"commitHooksThrewInfo should read another copy's issue",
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
		panicOf({ code: COMMIT_HOOKS_THREW, value: new Proxy({}, { get: boom }) }),
		new ThrowingCause({ message: "", cause: null }),
	];

	// When: reading every value with both accessors
	const verdicts = values.map(verdictsOf);

	// Then: every one is None, and none threw
	assertEquals(
		verdicts,
		values.map(() => [false, false]),
		"both accessors should be None for each value, without throwing",
	);
});
