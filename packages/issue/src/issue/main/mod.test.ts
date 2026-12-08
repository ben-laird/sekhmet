/** The main Issue, in method form. */

import { Panic } from "@sekhmet/primordials/panic";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Issue, isIssue, issue, readIssue } from "./mod.ts";

/** The config path a NotFound issue holds. */
const PATH = "app.json";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string> {
	return issue({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("main Issue is a mini one, and fromMini views a mini issue as main", () => {
	// Given: a mini issue
	const original = mini.issue({
		value: PATH,
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: it is viewed as main
	const view = Issue.fromMini(original);

	// Then: the view is main and mini at once, reads the same, and fromMini
	// returns a main issue unchanged
	assertInstanceOf(view, mini.Issue, "a main view should be a mini Issue");

	assertEquals(
		view.value(),
		mini.value(original),
		"the main view should read the mini issue's value",
	);

	assertStrictEquals(
		Issue.fromMini(view),
		view,
		"fromMini should return a main issue unchanged",
	);
});

Deno.test("readers are methods, and wrap returns a main Issue", () => {
	// Given: an issue
	const subject = notFound(PATH);

	// When: reading and wrapping it with methods
	const wrapped = subject.wrap({ code: "config/LoadFailed", message: "No." });

	// Then: each reads as the mini function does, and the wrapper is main
	assertEquals(subject.value(), PATH, "value() should read the issue's value");

	assertEquals(
		subject.code(),
		"config/NotFound",
		"code() should read the issue's code",
	);

	assertInstanceOf(wrapped, Issue, "wrap() should return a main Issue");

	assertStrictEquals(
		wrapped.value().cause,
		subject,
		"the wrapper should hold the issue as its cause",
	);

	assertEquals(
		wrapped.render(),
		"config/LoadFailed: No.\ncaused by config/NotFound: No config file.",
		"render() should print the wrapper, then its cause",
	);
});

Deno.test("raiseToPanic is a method, and its panic is caused by the main issue", () => {
	// Given: a main issue
	const subject = notFound(PATH);

	// When: it is made a panic with the method
	const thrown = assertThrows(
		() => subject.raiseToPanic(),
		Panic,
		"No config file.",
		"raiseToPanic() should throw a Panic",
	);

	// Then: the panic is named after the code and caused by the issue
	assertEquals(
		thrown.name,
		"Panic (config/NotFound)",
		"the panic's name should be the issue's code",
	);

	assertStrictEquals(
		thrown.cause,
		subject,
		"the panic's cause should be the main issue itself",
	);
});

Deno.test("toPanic is a method, and its panic is caused by the main issue", () => {
	// Given: a main issue
	const subject = notFound(PATH);

	// When: it is made a panic with the method, without throwing
	const made = subject.toPanic();

	// Then: the panic is named after the code and caused by the issue
	assertEquals(
		made.name,
		"Panic (config/NotFound)",
		"the panic's name should be the issue's code",
	);

	assertStrictEquals(
		made.cause,
		subject,
		"the panic's cause should be the main issue itself",
	);
});

Deno.test("readIssue hands out a main Issue, or undefined", () => {
	// Given: a mini issue, and a value that isn't one
	const original = mini.issue({
		value: PATH,
		code: "config/NotFound",
		message: "No.",
	});

	// When: each is read
	const snapshot = readIssue(original);
	const nothing = readIssue(PATH);

	// Then: the snapshot is a main Issue with what was read, and the other
	// reads as undefined
	assertInstanceOf(snapshot, Issue, "the snapshot should be a main Issue");

	assertEquals(
		snapshot.value(),
		PATH,
		"the snapshot's methods should read what was read",
	);

	assertEquals(nothing, undefined, "a non-issue should read as undefined");
});

Deno.test("isIssue recognizes main and mini issues alike", () => {
	// Given: a main issue and a mini one
	const candidates: unknown[] = [
		notFound(PATH),
		mini.issue({ value: PATH, code: "config/NotFound", message: "No." }),
	];

	// When: each is checked
	const results = candidates.map(isIssue);

	// Then: both are issues
	assertEquals(
		results,
		[true, true],
		"isIssue should recognize an issue in either form",
	);
});
