/**
 * Exercises `@sekhmet/enum`: every feature through its main entrypoint, and
 * Option, Result, ControlFlow (0.4.0), Either (0.5.0) and FailureMode (its
 * first release) again through mini barrels and single-function paths, including the 0.2.0 additions `maybe`,
 * `fallible`, `fallibleAsync` and `promiseResult`. Every rejection they meet
 * is captured as an `Err`, so the exercise never leaves an unhandled
 * rejection behind.
 *
 * @module
 */

import { Break, Continue, type ControlFlow } from "@sekhmet/enum/control-flow";
import {
	breakValue,
	Break as MiniBreak,
	mapBreak,
} from "@sekhmet/enum/control-flow/mini";
import { Continue as MiniContinue } from "@sekhmet/enum/control-flow/mini/core";
import { isContinue } from "@sekhmet/enum/control-flow/mini/predicates";
import { Enum, type Split } from "@sekhmet/enum/core";
import { match } from "@sekhmet/enum/core/mini/exit";
import { type Either, Left, Right } from "@sekhmet/enum/either";
import { either, Left as MiniLeft, mapLeft } from "@sekhmet/enum/either/mini";
import { flip } from "@sekhmet/enum/either/mini/transform";
import { unwrapRight } from "@sekhmet/enum/either/mini/unwrap";
import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
} from "@sekhmet/enum/failure-mode";
import {
	failureMode,
	FailedOpen as MiniFailedOpen,
	mapFailedClosed,
} from "@sekhmet/enum/failure-mode/mini";
import { failedClosed } from "@sekhmet/enum/failure-mode/mini/accessors";
import { FailedClosed as MiniFailedClosed } from "@sekhmet/enum/failure-mode/mini/core";
import { isFailedOpen } from "@sekhmet/enum/failure-mode/mini/predicates";
import { Active, Inactive, type Latch } from "@sekhmet/enum/latch";
import { Active as MiniActive } from "@sekhmet/enum/latch/mini";
import { latchSlot } from "@sekhmet/enum/latch-slot";
import {
	deactivate,
	latchSlot as miniLatchSlot,
} from "@sekhmet/enum/latch-slot/mini";
import { state as latchState } from "@sekhmet/enum/latch-slot/mini/accessors";
import { isInactive } from "@sekhmet/enum/latch-slot/mini/predicates";
import { maybe, None, type Option, Some } from "@sekhmet/enum/option";
import { filter, Some as MiniSome } from "@sekhmet/enum/option/mini";
import { maybe as miniMaybe } from "@sekhmet/enum/option/mini/nullable";
import { map } from "@sekhmet/enum/option/mini/transform";
import { unwrapOr } from "@sekhmet/enum/option/mini/unwrap";
import { optionSlot } from "@sekhmet/enum/option-slot";
import {
	insert,
	optionSlot as miniOptionSlot,
} from "@sekhmet/enum/option-slot/mini";
import { state } from "@sekhmet/enum/option-slot/mini/accessors";
import { isNone } from "@sekhmet/enum/option-slot/mini/predicates";
import { compareNumbers, compareStrings } from "@sekhmet/enum/ordering";
import { Pending, Ready } from "@sekhmet/enum/poll";
import {
	Err,
	fallible,
	fallibleAsync,
	Ok,
	promiseResult,
	type Result,
} from "@sekhmet/enum/result";
import { mapErr } from "@sekhmet/enum/result/mini";
import { Err as MiniErr } from "@sekhmet/enum/result/mini/core";
import { fallible as miniFallible } from "@sekhmet/enum/result/mini/fallible";
import { unwrapErr } from "@sekhmet/enum/result/mini/unwrap";
import { expectEqual } from "../check.ts";

function findUser(id: number): Option<{ name: string }> {
	return id === 1 ? Some({ name: "Ada" }) : None();
}

function parsePort(text: string): Result<number, string> {
	const port = Number(text);
	return Number.isInteger(port) && port > 0
		? Ok(port)
		: Err(`invalid port: ${text}`);
}

function lookup(key: string): Either<number, string> {
	return key === "port" ? Left(8080) : Right(key);
}

function check(n: number): ControlFlow<string, number> {
	return n < 0 ? Break(`negative: ${n}`) : Continue(n);
}

function onOutage(critical: boolean): FailureMode<string, number> {
	return critical ? FailedClosed(503) : FailedOpen("stale cache");
}

function exerciseFailureMode(): void {
	expectEqual({
		label: "failure-mode main chain",
		actual: [
			onOutage(true)
				.mapFailedClosed((status) => status + 1)
				.failedClosed()
				.unwrapOr(0),
			onOutage(false).toEither().leftOr(""),
			onOutage(true)
				.mapFailedOpen((source) => source.length)
				.map((n) => n * 2)
				.failedClosedOr(0),
		],
		expected: [504, "stale cache", 1006],
	});
	expectEqual({
		label: "failure-mode mini chain",
		actual: [
			failureMode(
				mapFailedClosed(MiniFailedClosed<string, number>(503), String),
				{
					onOpen: (source) => `served from ${source}`,
					onClosed: (status) => `refused with ${status}`,
				},
			),
			unwrapOr(failedClosed(MiniFailedOpen<string, number>("cache")), 0),
			isFailedOpen(MiniFailedOpen("cache")),
		],
		expected: ["refused with 503", 0, true],
	});
}

function exerciseEitherAndControlFlow(): void {
	expectEqual({
		label: "either main chain",
		actual: [
			lookup("port")
				.mapLeft((port) => port + 1)
				.left()
				.unwrapOr(0),
			lookup("host").either({
				onLeft: (port) => `port ${port}`,
				onRight: (name) => `unknown ${name}`,
			}),
		],
		expected: [8081, "unknown host"],
	});
	expectEqual({
		label: "either mini chain",
		actual: [
			either(
				mapLeft(MiniLeft<number, string>(1), (n) => n * 2),
				{
					onLeft: (n) => `left ${n}`,
					onRight: (s) => `right ${s}`,
				},
			),
			unwrapRight(flip(MiniLeft("swapped"))),
		],
		expected: ["left 2", "swapped"],
	});

	expectEqual({
		label: "control-flow main chain",
		actual: [-1, 1].map((n) =>
			check(n)
				.mapBreak((reason) => reason.toUpperCase())
				.breakValue()
				.unwrapOr("ok"),
		),
		expected: ["NEGATIVE: -1", "ok"],
	});
	expectEqual({
		label: "control-flow mini chain",
		actual: [
			unwrapOr(breakValue(mapBreak(MiniBreak("stop"), (s) => s.length)), 0),
			isContinue(MiniContinue(1)),
		],
		expected: [4, true],
	});
}

type Shape = Split<{ Circle: [radius: number]; Square: [side: number] }>;

const parseJson = fallible({
	fn: (text: string): unknown => {
		return JSON.parse(text);
	},
	parseErr: ({ args: [text] }) => {
		return `not JSON: ${text}`;
	},
});

const loadUser = fallibleAsync({
	fn: async (id: number): Promise<string> => {
		await Promise.resolve();
		if (id !== 1) throw new Error(`no user ${id}`);
		return "Ada";
	},
	parseErr: ({ error }) => {
		return error instanceof Error ? error.message : String(error);
	},
});

function settle(ok: boolean): Promise<Result<number, string>> {
	return promiseResult<number, string>((resolve, reject) => {
		if (ok) {
			resolve(21);
		} else {
			reject("refused");
		}
	});
}

async function exerciseAdditions(): Promise<void> {
	expectEqual({
		label: "maybe main chain",
		actual: [
			maybe(null).isNone(),
			maybe(0)
				.map((n) => n + 1)
				.unwrapOr(-1),
		],
		expected: [true, 1],
	});
	expectEqual({
		label: "maybe mini",
		actual: [unwrapOr(miniMaybe(undefined), 7), unwrapOr(miniMaybe(""), "x")],
		expected: [7, ""],
	});

	expectEqual({
		label: "fallible main chain",
		actual: [
			parseJson("{")
				.mapErr((e) => e.toUpperCase())
				.unwrapErr(),
			parseJson("[1,2]")
				.map((value) => Array.isArray(value))
				.unwrapOr(false),
		],
		expected: ["NOT JSON: {", true],
	});
	const miniParse = miniFallible({
		fn: (text: string): unknown => {
			return JSON.parse(text);
		},
		parseErr: () => {
			return "bad";
		},
	});
	expectEqual({
		label: "fallible mini",
		actual: unwrapErr(miniParse("{")),
		expected: "bad",
	});

	const [found, missing] = await Promise.all([loadUser(1), loadUser(2)]);
	expectEqual({
		label: "fallibleAsync main chain",
		actual: [
			found.map((name) => name.length).unwrapOr(0),
			missing.mapErr((e) => e.toUpperCase()).unwrapErr(),
		],
		expected: [3, "NO USER 2"],
	});

	const [settled, refused] = await Promise.all([settle(true), settle(false)]);
	expectEqual({
		label: "promiseResult main chain",
		actual: [
			settled.map((n) => n * 2).unwrapOr(0),
			refused.mapErr((e) => e.length).unwrapErr(),
		],
		expected: [42, 7],
	});
}

/** Runs the exercise. */
export async function exercise(): Promise<void> {
	expectEqual({
		label: "option main chain",
		actual: [1, 2].map((id) =>
			findUser(id)
				.map((user) => user.name)
				.unwrapOr("anonymous"),
		),
		expected: ["Ada", "anonymous"],
	});
	expectEqual({
		label: "option mini chain",
		actual: unwrapOr(
			filter(
				map(MiniSome(21), (n) => n * 2),
				(n) => n > 40,
			),
			0,
		),
		expected: 42,
	});

	expectEqual({
		label: "result main chain",
		actual: [
			parsePort("8080").unwrapOr(80),
			parsePort("http")
				.mapErr((e) => e.toUpperCase())
				.unwrapErr(),
		],
		expected: [8080, "INVALID PORT: HTTP"],
	});
	expectEqual({
		label: "result mini chain",
		actual: unwrapErr(mapErr(MiniErr("boom"), (e) => e.length)),
		expected: 4,
	});

	const people = [
		{ name: "Bea", age: 30 },
		{ name: "Al", age: 30 },
		{ name: "Cy", age: 20 },
	];
	people.sort((a, b) =>
		compareNumbers(a.age, b.age)
			.andThen(compareStrings(a.name, b.name))
			.toNumber(),
	);
	expectEqual({
		label: "ordering sort",
		actual: people.map((p) => p.name),
		expected: ["Cy", "Al", "Bea"],
	});

	const slot = optionSlot(Some(42));
	const held = slot.state();
	expectEqual({
		label: "option-slot main",
		actual: [slot.take().unwrap(), slot.isNone(), held.unwrap()],
		expected: [42, true, 42],
	});

	const miniSlot = miniOptionSlot(MiniSome(1));
	expectEqual({
		label: "option-slot mini",
		actual: [
			insert(miniSlot, 2),
			unwrapOr(state(miniSlot), 0),
			isNone(miniSlot),
		],
		expected: [2, 2, false],
	});

	const closed: Latch<string, string> = Inactive("closed by peer");
	expectEqual({
		label: "latch",
		actual: [closed.isActive(), closed.unwrapInactive()],
		expected: [false, "closed by peer"],
	});

	const connection = latchSlot<string, string>(Active("socket"));
	const open = connection.state();
	connection.deactivate("closed by peer");
	expectEqual({
		label: "latch-slot main",
		actual: [
			connection.isActive(),
			connection.state().unwrapInactive(),
			open.unwrap(),
		],
		expected: [false, "closed by peer", "socket"],
	});

	const miniConnection = miniLatchSlot<string, string>(MiniActive("socket"));
	const miniOpen = latchState(miniConnection);
	deactivate(miniConnection, "closed by peer");
	expectEqual({
		label: "latch-slot mini",
		actual: [
			isInactive(miniConnection),
			miniOpen === latchState(miniConnection),
		],
		expected: [true, false],
	});

	expectEqual({
		label: "poll",
		actual: [
			Ready(1)
				.map((n) => n + 1)
				.isReady(),
			Pending<number>().isPending(),
		],
		expected: [true, true],
	});

	const square = new Enum<Shape>("Square", 3);
	const area = (shape: Enum<Shape>): number =>
		match(shape)({
			Circle: (radius) => Math.PI * radius ** 2,
			Square: (side) => side ** 2,
		});
	expectEqual({ label: "core match", actual: area(square), expected: 9 });

	exerciseEitherAndControlFlow();
	exerciseFailureMode();
	await exerciseAdditions();
}
