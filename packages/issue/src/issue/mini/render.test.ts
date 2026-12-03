/** `render` prints an issue and the chain of issues that caused it. */

import { struct } from "@sekhmet/primordials/struct";
import { assertEquals } from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { render } from "./render.ts";
import { wrap } from "./transform.ts";

/** The code of an issue whose cause can't be followed. */
const CODE = "io/WriteFailed";

/** The message of an issue whose cause can't be followed. */
const MESSAGE = "Couldn't write.";

/** A Proxy whose every trap throws, as a hostile caller might pass. */
function hostileProxy(): object {
	const refuse = (): never => {
		throw new Error("no reads here");
	};

	return new Proxy({}, { get: refuse, has: refuse, ownKeys: refuse });
}

/** A NotFound issue with all its wording. */
function notFound(): Issue<string> {
	return issue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file at `app.json`.",
		hint: "Create one.",
		docs: "https://example.com/config",
	});
}

Deno.test("render() prints the code, message, hint and docs", () => {
	// Given: an issue with all its wording
	const subject = notFound();

	// When: it is rendered
	const text = render(subject);

	// Then: a heading, then the hint and docs indented
	assertEquals(
		text,
		[
			"config/NotFound: No config file at `app.json`.",
			"  hint: Create one.",
			"  docs: https://example.com/config",
		].join("\n"),
		"render should print a heading line, then the hint and docs indented",
	);
});

Deno.test("render() leaves out a missing hint or docs", () => {
	// Given: a bare issue
	const subject = issue({
		value: "x",
		code: "a/B",
		message: "Bad.",
	});

	// When: it is rendered
	const text = render(subject);

	// Then: one heading line
	assertEquals(
		text,
		"a/B: Bad.",
		"a bare issue should render as one heading line",
	);
});

Deno.test("render() follows a wrapped chain, each cause once", () => {
	// Given: a cause wrapped twice
	const cause = notFound();
	const middle = wrap(cause, {
		code: "config/LoadFailed",
		message: "Couldn't load.",
	});
	const top = wrap(middle, {
		code: "app/StartFailed",
		message: "Couldn't start.",
		hint: "See below.",
	});

	// When: the top is rendered
	const text = render(top);

	// Then: every issue in the chain, outermost first
	assertEquals(
		text,
		[
			"app/StartFailed: Couldn't start.",
			"  hint: See below.",
			"caused by config/LoadFailed: Couldn't load.",
			"caused by config/NotFound: No config file at `app.json`.",
			"  hint: Create one.",
			"  docs: https://example.com/config",
		].join("\n"),
		"render should print every issue in the chain once, outermost first",
	);
});

Deno.test("render() ignores a cause that isn't an issue", () => {
	// Given: an issue whose value has a non-issue cause
	const subject = issue({
		value: { cause: "disk full" },
		code: "io/WriteFailed",
		message: "Couldn't write.",
	});

	// When: it is rendered
	const text = render(subject);

	// Then: only the issue itself
	assertEquals(
		text,
		"io/WriteFailed: Couldn't write.",
		"a cause that isn't an issue should not be rendered",
	);
});

Deno.test("render() prints each issue once, even in a cycle", () => {
	// Given: two issues whose values name each other as cause
	interface Cyclic {
		cause: Issue<Cyclic> | undefined;
	}
	// An issue never changes, but a value it holds can: close the loop there
	const firstValue: Cyclic = { cause: undefined };
	const first = issue({
		value: firstValue,
		code: "a/First",
		message: "First.",
	});
	const second = issue<Cyclic>({
		value: { cause: first },
		code: "a/Second",
		message: "Second.",
	});
	firstValue.cause = second;

	// When: one of them is rendered
	const text = render(first);

	// Then: each is printed once, and the chain stops
	assertEquals(
		text,
		["a/First: First.", "caused by a/Second: Second."].join("\n"),
		"render should print each issue of a cycle once, then stop",
	);
});

Deno.test("render() follows a cause built by another copy of the package", () => {
	// Given: an issue whose cause is issue-shaped but not an instance of our
	// class, as a second copy of the package would build it
	const foreignCause = {
		[struct]: {
			value: undefined,
			code: "disk/Full",
			message: "The disk is full.",
			hint: "Free some space.",
		},
	};
	const subject = issue({
		value: { cause: foreignCause },
		code: "io/WriteFailed",
		message: "Couldn't write.",
	});

	// When: it is rendered
	const text = render(subject);

	// Then: the cause is rendered like any issue
	assertEquals(
		text,
		[
			"io/WriteFailed: Couldn't write.",
			"caused by disk/Full: The disk is full.",
			"  hint: Free some space.",
		].join("\n"),
		"render should follow an issue-shaped cause from another copy",
	);
});

Deno.test("render() stops at a cause of another kind, or one whose reads throw", () => {
	// Given: an enum-shaped struct and a hostile Proxy as causes, and a
	// hostile Proxy as the value itself
	const causes = [{ [struct]: { variant: ["Some", 1] } }, hostileProxy()];
	const subjects = [
		...causes.map((cause) => {
			return issue({ value: { cause }, code: CODE, message: MESSAGE });
		}),
		issue({ value: hostileProxy(), code: CODE, message: MESSAGE }),
	];

	// When: each is rendered
	const texts = subjects.map(render);

	// Then: each renders as its heading alone, without throwing
	assertEquals(
		texts,
		subjects.map(() => `${CODE}: ${MESSAGE}`),
		"render should stop at a cause that isn't an issue, or can't be read",
	);
});
