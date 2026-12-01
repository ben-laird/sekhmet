/**
 * Prototype (#164): what could hold where recovering an issue stands, once the
 * issue only describes it. Each scenario is written with a `RecoverableSlot`
 * (`@sekhmet/issue`), with an immutable value that an attempt returns the next
 * of, and with no state: a `Recovery`'s `Outcome` (`@sekhmet/panic`) alone, and
 * a `DispatchController` (`@sekhmet/dispatch`) where the repair is shared.
 */

import { DispatchController } from "@sekhmet/dispatch";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import * as outcomes from "@sekhmet/panic/outcome";
import { resolved, type Vow, vowWithResolver } from "@sekhmet/vow";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { AlreadyHandled, Handled } from "@/src/attempt/main/mod.ts";
import { type Issue, issue } from "@/src/description/main/mod.ts";
import * as mini from "@/src/description/mini/mod.ts";
import * as recoverable from "@/src/recoverable/main/mod.ts";
import { Recovery, succeed, sync } from "@/src/recovery/main/mod.ts";
import { recoverableSlot, recoverWith } from "./mod.ts";

/** The facts of a missing config. */
interface Path {
	/** Where the config should have been */
	readonly path: string;
}

/** The port the default config serves on. */
const DEFAULT_PORT = 8080;

/** The port a slower repair finds. */
const SLOW_PORT = 3000;

/** An issue for a missing config. */
function notFound(): Issue<Path> {
	return issue({
		value: { path: "app.json" },
		code: "config/NotFound",
		message: "No config file at `app.json`.",
	});
}

/** A recovery that settles only when the test resolves it. */
function deferred(): {
	readonly recovery: Recovery<Path, number, string>;
	readonly settle: (port: number) => void;
} {
	const { vow, resolve } =
		vowWithResolver<outcomes.Outcome<number, string, unknown>>();
	return {
		recovery: new Recovery(() => vow),
		settle: (port) => resolve(outcomes.Ok(port)),
	};
}

/** What a settled vow holds. */
function settled<T>(vow: Vow<T>): T {
	return vow.poll().expectReady("the vow should have settled");
}

/**
 * Alternative (b): an attempt on an immutable `Recoverable` that settles as
 * the next one, or the error.
 */
function attemptNext<T, R, E>({
	state,
	recovery,
}: {
	readonly state: recoverable.Recoverable<T, R>;
	readonly recovery: Recovery<T, R, E>;
}): Vow<outcomes.Outcome<recoverable.Recoverable<T, R>, E, unknown>> {
	if (state.isHandled()) return resolved(outcomes.Ok(state));

	return recovery.run(state.unwrapUnhandled()).map((ended) => {
		return ended.map((residue): recoverable.Recoverable<T, R> => {
			return recoverable.Handled<T, R>(residue);
		});
	});
}

/**
 * Alternative (c): recovers any `Err` with a recovery of its value, keeping the
 * value when the recovery fails. It needs no state and no slot.
 */
function recoverErr<T, R>({
	result,
	recovery,
}: {
	readonly result: Result<R, T>;
	readonly recovery: Recovery<T, R, unknown>;
}): Vow<outcomes.Outcome<R, T, unknown>> {
	if (result.isOk()) return resolved(outcomes.Ok<R, T>(result.unwrap()));

	const value = result.unwrapErr();
	return recovery.run(value).map((ended) => ended.mapErr(() => value));
}

Deno.test("one problem and one repair: a slot, a next value, or the outcome alone", () => {
	// Given: an issue, and a recovery of its facts
	const missing = notFound();
	const useDefault = succeed<Path, number>(DEFAULT_PORT);

	// When: (a) a slot of the facts is attempted
	const slot = recoverableSlot<Path, number>(
		recoverable.Unhandled(missing.value()),
	);
	const ended = settled(slot.attempt(useDefault));

	// When: (b) the next state is asked for
	const next = settled(
		attemptNext({
			state: recoverable.Unhandled<Path, number>(missing.value()),
			recovery: useDefault,
		}),
	);

	// When: (c) the recovery is run on the facts
	const outcome = settled(useDefault.run(missing.value()));

	// Then: each has the port, and the issue still holds its facts and wording
	assertEquals(
		[ended.unwrap(), next.unwrap().unwrapHandled(), outcome.unwrap()],
		[DEFAULT_PORT, DEFAULT_PORT, DEFAULT_PORT],
		"each form should recover the port",
	);

	assertEquals(
		missing.render(),
		"config/NotFound: No config file at `app.json`.",
		"a description should read the same after a recovery",
	);
});

Deno.test("one problem and two repairs racing: only a shared place agrees on one residue", () => {
	// Given: two repairs of the same facts, the default one finishing first
	const panics = definePanicRuntime();
	const facts = notFound().value();
	const a = { slow: deferred(), quick: deferred() };
	const b = { slow: deferred(), quick: deferred() };
	const c = { slow: deferred(), quick: deferred() };

	// Given: (a) both attempted on one slot
	const slot = recoverableSlot<Path, number>(recoverable.Unhandled(facts));
	const slotEnds = [
		slot.attempt(a.slow.recovery),
		slot.attempt(a.quick.recovery),
	];

	// Given: (b) both asked for the next state of one immutable value
	const state = recoverable.Unhandled<Path, number>(facts);
	const nextEnds = [b.slow, b.quick].map(({ recovery }) => {
		return attemptNext({ state, recovery });
	});

	// Given: (c) both dispatching the port they find to one controller
	const port = new DispatchController<number>({ panics });
	const stopLosers = port.signal.toAbortSignal();
	const dispatchEnds = [c.slow, c.quick].map(({ recovery }) => {
		return recovery.run(facts).map((ended) => {
			return ended.map((found) => port.dispatch(found));
		});
	});

	// When: the quick repairs finish
	for (const { quick } of [a, b, c]) quick.settle(DEFAULT_PORT);

	// Then: (c) alone tells the repair still running that it lost
	assert(stopLosers.aborted, "a dispatch should be able to stop the losers");

	assert(
		slotEnds[0]?.isPending(),
		"a slot should leave the losing attempt running, untold",
	);

	// When: the slow ones finish
	for (const { slow } of [a, b, c]) slow.settle(SLOW_PORT);

	// Then: (a) the slot kept the first, and each attempt knows how it ended
	assertEquals(
		slotEnds.map(settled),
		[AlreadyHandled(DEFAULT_PORT), Handled(DEFAULT_PORT)],
		"the slot should keep the first residue, and tell the loser so",
	);

	// Then: (b) the two disagree, and each believes it handled the value
	assertEquals(
		nextEnds.map((end) => settled(end).unwrap().unwrapHandled()),
		[SLOW_PORT, DEFAULT_PORT],
		"immutable values should end up with two residues",
	);

	// Then: (c) the controller kept the first, and tells the loser so
	assertEquals(
		dispatchEnds.map((end) => settled(end).unwrap().isSome()),
		[true, false],
		"a dispatch should give the loser the value already there",
	);

	assertEquals(
		port.signal.poll().expectReady("a port should be dispatched"),
		DEFAULT_PORT,
		"the controller should keep the first residue",
	);
});

Deno.test("recovering the Err of a Result needs no slot", () => {
	// Given: a config that is missing, as a slot and as a plain issue
	const missing = notFound();
	const slot = recoverableSlot<Path, number>(
		recoverable.Unhandled(missing.value()),
	);
	const inSlot: Result<number, typeof slot> = Err(slot);
	const plain: Result<number, Issue<Path>> = Err(missing);
	const useDefault = succeed<Path, number>(DEFAULT_PORT);

	// Given: a recovery of the facts, taken to the issue that holds them
	const ofIssue = useDefault.mapInput((held: Issue<Path>) => held.value());

	// When: each is recovered, and the plain one again with one that fails
	const fromSlot = settled(
		recoverWith({ result: inSlot, recovery: useDefault }),
	);
	const fromPlain = settled(recoverErr({ result: plain, recovery: ofIssue }));
	const kept = settled(
		recoverErr({
			result: plain,
			recovery: sync<Issue<Path>, number, string>(() => Err("offline")),
		}),
	);

	// Then: both give the port, and a failure keeps the issue itself
	assertEquals(
		[fromSlot.unwrap(), fromPlain.unwrap()],
		[DEFAULT_PORT, DEFAULT_PORT],
		"both should recover the port",
	);

	assertStrictEquals(
		kept.unwrapErr(),
		missing,
		"a failed recovery should keep the same issue",
	);
});

Deno.test("recovering through a cause is a mapInput once issues hold no state", () => {
	// Given: an issue caused by another
	const loadFailed = notFound().wrap({
		code: "config/LoadFailed",
		message: "Couldn't load the config.",
	});

	// Given: a recovery of the cause's facts, taken to the wrapper's
	const useDefault = succeed<Path, number>(DEFAULT_PORT);
	const viaCause = useDefault.mapInput(
		({ cause }: ReturnType<typeof loadFailed.value>) => mini.value(cause),
	);

	// When: it is run on the wrapper's value
	const outcome = settled(viaCause.run(loadFailed.value()));

	// Then: the cause's recovery recovered the wrapper
	assertEquals(
		outcome.unwrap(),
		DEFAULT_PORT,
		"the cause's recovery should recover the wrapper",
	);
});

Deno.test("a restart (#94) is a recovery the detector runs in place, with no slot", () => {
	// Given: a detector that asks its handler about each bad line, and carries on
	const sumPorts = ({
		lines,
		onBadLine,
	}: {
		readonly lines: readonly string[];
		readonly onBadLine: Recovery<Issue<string>, number, unknown>;
	}): number => {
		return lines.reduce((sum, line) => {
			const port = Number(line);
			if (!Number.isNaN(port)) return sum + port;

			const badLine = issue({
				value: line,
				code: "ports/BadLine",
				message: `\`${line}\` is not a port.`,
			});
			return sum + settled(onBadLine.run(badLine)).unwrap();
		}, 0);
	};

	// When: the caller decides, by the issue, to count a bad line as one
	const asked: string[] = [];
	const total = sumPorts({
		lines: ["1", "x", "2"],
		onBadLine: sync<Issue<string>, number, never>((bad) => {
			asked.push(bad.render());
			return Ok(1);
		}),
	});

	// Then: the detector continued with the answer
	assertEquals(
		{ total, asked },
		{ total: 4, asked: ["ports/BadLine: `x` is not a port."] },
		"the detector should continue in place with the handler's answer",
	);
});
