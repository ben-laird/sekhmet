/** `render` prints an issue and the chain of issues that caused it. */

import { getStructParams, struct } from "@sekhmet/primordials/struct";
import { assertEquals } from "@std/assert";
import { type Issue, issue } from "./core.ts";
import { isIssue } from "./predicates.ts";
import { readIssue } from "./read.ts";
import { render } from "./render.ts";
import { MAX_CAUSES, TRUNCATED, UNREADABLE_ISSUE } from "./shape.ts";
import { wrap } from "./transform.ts";

/** The code of the issue at the head of a chain. */
const CODE = "io/WriteFailed";

/** The message of the issue at the head of a chain. */
const MESSAGE = "Couldn't write.";

/** The heading `render` prints for the head issue. */
const HEADING = `${CODE}: ${MESSAGE}`;

/** An issue with the head's wording, whose value is `value`. */
function headIssue(value: unknown): Issue<unknown> {
	return issue({ value, code: CODE, message: MESSAGE });
}

/**
 * Gives `subject`'s `code` a getter that answers `first` on its first read
 * and a number on every read after, as another copy's struct could.
 */
function makeFickle({
	subject,
	first,
}: {
	readonly subject: Issue<unknown>;
	readonly first: string;
}): void {
	let reads = 0;
	Object.defineProperty(getStructParams(subject), "code", {
		get: (): unknown => {
			reads += 1;
			return reads === 1 ? first : 42;
		},
	});
}

/** An issue whose `cause` getter builds a new issue, like it, on every read. */
function lazyChain(depth: number): Issue<unknown> {
	return issue({
		value: {
			get cause(): Issue<unknown> {
				return lazyChain(depth + 1);
			},
		},
		code: `lazy/Link${depth}`,
		message: "Another link.",
	});
}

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
	const subject = headIssue({ cause: foreignCause });

	// When: it is rendered
	const text = render(subject);

	// Then: the cause is rendered like any issue
	assertEquals(
		text,
		[
			HEADING,
			"caused by disk/Full: The disk is full.",
			"  hint: Free some space.",
		].join("\n"),
		"render should follow an issue-shaped cause from another copy",
	);
});

Deno.test("render() stops at a cause of another kind, or one whose reads throw", () => {
	// Given: an enum-shaped struct, a hostile Proxy and a revoked Proxy as
	// causes, and a hostile Proxy as the value itself
	const revocable = Proxy.revocable({}, {});
	revocable.revoke();
	const causes = [
		{ [struct]: { variant: ["Some", 1] } },
		hostileProxy(),
		revocable.proxy,
	];
	const subjects = [
		...causes.map((cause) => {
			return headIssue({ cause });
		}),
		headIssue(hostileProxy()),
	];

	// When: each is rendered
	const texts = subjects.map(render);

	// Then: each renders as its heading alone, without throwing
	assertEquals(
		texts,
		subjects.map(() => HEADING),
		"render should stop at a cause that isn't an issue, or can't be read",
	);
});

Deno.test("render() prints each issue of a cycle built by another copy once", () => {
	// Given: two issue-shaped structs from another copy, each the other's cause
	const firstValue: { cause?: object } = {};
	const first = {
		[struct]: { value: firstValue, code: "a/First", message: "First." },
	};
	const second = {
		[struct]: { value: { cause: first }, code: "a/Second", message: "Second." },
	};
	firstValue.cause = second;

	// When: an issue caused by the first is rendered
	const text = render(headIssue({ cause: first }));

	// Then: each is printed once, and the chain stops
	assertEquals(
		text,
		[HEADING, "caused by a/First: First.", "caused by a/Second: Second."].join(
			"\n",
		),
		"render should print each issue of a foreign cycle once, then stop",
	);
});

Deno.test("render() reads the issue once, so it never throws when one lies", () => {
	// Given: an issue whose code answers once, then lies, after a check has
	// made its one honest read
	const subject = headIssue(undefined);
	makeFickle({ subject, first: CODE });
	const checked = isIssue(subject);

	// When: it is rendered
	const text = render(subject);

	// Then: it passed the check, and renders as unreadable without throwing
	assertEquals(checked, true, "the first read should pass the check");

	assertEquals(
		text,
		UNREADABLE_ISSUE,
		"an issue that no longer reads as one should render as unreadable",
	);
});

Deno.test("render() reads a cause once, and renders what it read", () => {
	// Given: an issue whose cause's code answers once, then lies
	const cause = issue<unknown>({
		value: undefined,
		code: "placeholder/Code",
		message: "The disk is full.",
	});
	makeFickle({ subject: cause, first: "disk/Full" });

	// When: an issue caused by it is rendered
	const text = render(headIssue({ cause }));

	// Then: the cause renders with the code it gave on its one read
	assertEquals(
		text,
		[HEADING, "caused by disk/Full: The disk is full."].join("\n"),
		"render should print a cause from its one read",
	);
});

Deno.test("render() stops a chain that never repeats after its cap", () => {
	// Given: an issue whose cause getter builds a new issue on every read
	const subject = lazyChain(0);

	// When: it is rendered
	const lines = render(subject).split("\n");

	// Then: the head, the capped number of causes, then a truncation line
	assertEquals(
		lines.length,
		MAX_CAUSES + 2,
		"render should print the head, then the capped number of causes",
	);

	assertEquals(
		[lines[MAX_CAUSES], lines[MAX_CAUSES + 1]],
		[`caused by lazy/Link${MAX_CAUSES}: Another link.`, TRUNCATED],
		"render should end a capped chain with a truncation line",
	);
});

Deno.test("render() prints a chain of exactly the cap in full", () => {
	// Given: an issue wrapped so it has exactly the capped number of causes
	let subject: Issue<unknown> = headIssue(undefined);
	for (let link = 1; link <= MAX_CAUSES; link++) {
		subject = wrap(subject, { code: `link/L${link}`, message: "A link." });
	}

	// When: it is rendered
	const lines = render(subject).split("\n");

	// Then: every issue is printed, with no truncation line
	assertEquals(
		lines.length,
		MAX_CAUSES + 1,
		"render should print the head and every cause up to the cap",
	);

	assertEquals(
		lines.at(-1),
		`caused by ${HEADING}`,
		"the last line should be the deepest cause, not a truncation line",
	);
});

Deno.test("render() prints each issue of a cycle once, rendered directly or from a snapshot", () => {
	// Given: two issues, each the other's cause, and an issue that is its
	// own cause
	interface Cyclic {
		cause: Issue<Cyclic> | undefined;
	}
	// An issue never changes, but a value it holds can: close the loops there
	const firstValue: Cyclic = { cause: undefined };
	const first = issue({ value: firstValue, code: "a/A", message: "A." });
	firstValue.cause = issue<Cyclic>({
		value: { cause: first },
		code: "b/B",
		message: "B.",
	});
	const selfValue: Cyclic = { cause: undefined };
	const itself = issue({ value: selfValue, code: "s/S", message: "S." });
	selfValue.cause = itself;

	// When: each is rendered directly, and from a snapshot, which shares its
	// value with the original
	const snapshotOfFirst = readIssue(first);
	const snapshotOfItself = readIssue(itself);
	const texts = [
		render(first),
		snapshotOfFirst && render(snapshotOfFirst),
		render(itself),
		snapshotOfItself && render(snapshotOfItself),
	];

	// Then: each issue is printed once either way
	const pair = ["a/A: A.", "caused by b/B: B."].join("\n");

	assertEquals(
		texts,
		[pair, pair, "s/S: S.", "s/S: S."],
		"render should print each issue of a cycle once, even from a snapshot",
	);
});
