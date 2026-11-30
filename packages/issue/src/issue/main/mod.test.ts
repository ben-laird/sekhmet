/** The main Issue, in method form. */

import { Option } from "@sekhmet/enum/option";
import { Err, Result } from "@sekhmet/enum/result";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { Attempt } from "../../attempt/main/mod.ts";
import { fail, succeed } from "../../recovery/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Issue, issue, recoverWith } from "./mod.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("main Issue is a mini one, and fromMini shares the mini one's state", () => {
	// Given: a mini issue, and its main view
	const original = mini.issue<string, number>({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});
	const view = Issue.fromMini(original);

	// When: the view is handled
	view.handle(8080);

	// Then: the mini issue switched too, since both share one state
	assertInstanceOf(view, mini.Issue, "a main view should be a mini Issue");

	assertEquals(
		mini.isHandled(original),
		true,
		"handling the main view should switch the mini issue too",
	);

	assertStrictEquals(
		Issue.fromMini(view),
		view,
		"fromMini should return a main issue unchanged",
	);
});

Deno.test("attempt resolves with a main Attempt and switches the issue", async () => {
	// Given: an unhandled issue
	/** The port the recovery succeeds with. */
	const PORT = 8080;

	const subject = notFound("app.json");

	// When: a composed recovery is attempted with the method
	const ended = await subject.attempt(succeed(PORT)).wait();

	// Then: the attempt is main, and the issue is handled
	assertInstanceOf(
		ended,
		Attempt,
		"attempt() should settle with a main Attempt",
	);

	assertEquals(
		ended.isHandled(),
		true,
		"a succeeding recovery should settle Handled",
	);

	assertEquals(
		subject.unwrapHandled(),
		PORT,
		"the issue should hold the recovery's residue",
	);
});

Deno.test("readers return main Option and Result, and wrap returns a main Issue", () => {
	// Given: an unhandled issue
	/** The config path the issue holds. */
	const PATH = "app.json";

	/** The port to fall back to. */
	const FALLBACK_PORT = 80;

	const subject = notFound(PATH);

	// When: reading and wrapping it with methods
	const value = subject.unhandled();
	const result = subject.toResult();
	const wrapped = subject.wrap({ code: "config/LoadFailed", message: "No." });

	// Then: each is the main class, so chaining continues
	assertInstanceOf(value, Option, "value() should return a main Option");

	assertInstanceOf(result, Result, "toResult() should return a main Result");

	assertInstanceOf(wrapped, Issue, "wrap() should return a main Issue");

	assertEquals(
		value.unwrap(),
		PATH,
		"value() should hold an unhandled issue's value",
	);

	assertStrictEquals(
		result.unwrapErr(),
		subject,
		"toResult() should hold an unhandled issue itself as Err",
	);

	assertEquals(
		wrapped.render(),
		"config/LoadFailed: No.\ncaused by config/NotFound: No config file.",
		"render() should print the wrapper, then its cause",
	);

	assertEquals(
		subject.handledOr(FALLBACK_PORT),
		FALLBACK_PORT,
		"handledOr() should give the fallback while unhandled",
	);
});

Deno.test("recoverWith resolves with a main Outcome", async () => {
	// Given: an Err holding an issue, and a recovery that fails
	const subject = notFound("app.json");
	const loaded: Result<number, Issue<string, number>> = Err(subject);

	// When: it is recovered
	const result = await recoverWith({
		result: loaded,
		recovery: fail<string, string>("no"),
	}).wait();

	// Then: a main Outcome whose Err is the same issue, viewed as main
	assertInstanceOf(
		result,
		Outcome,
		"recoverWith should settle with a main Outcome",
	);

	assertStrictEquals(
		result.unwrapErr(),
		subject,
		"a failed recovery should keep the same issue as the Err",
	);
});
