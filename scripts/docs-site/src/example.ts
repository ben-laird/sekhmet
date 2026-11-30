/**
 * Reads a test file as a literate example: its leading `/** … *\/` doc
 * comment, the `@sekhmet/*` packages it imports, the top-level code that
 * sets it up, and each `Deno.test` and `t.step` as a heading over passages
 * of Given/When/Then prose and the exact code between them.
 *
 * The file is parsed with the TypeScript compiler's own parser
 * (`ts.createSourceFile`), which is syntax only: no type checking, no file
 * access. A scanner of our own would have to get strings, template
 * literals, regular expressions and comments right to find statement and
 * comment boundaries; the compiler already does, so code passages are
 * sliced from the source by the positions it reports, never reprinted.
 *
 * Pure: the caller reads the file.
 *
 * @module
 */

import ts from "typescript";
import { err, ok, type Result } from "./result.ts";

/** A test file to read as an example. */
export interface ExampleSource {
	/** The file's repository path, e.g. `tests/e2e/deploy-pipeline.test.ts`. */
	readonly file: string;
	/** The TypeScript source. */
	readonly text: string;
}

/** The three Given/When/Then markers a test's comments use. */
export type Marker = "Given" | "When" | "Then";

/** One passage of a test's body, in reading order. */
export type Passage =
	| {
			readonly kind: "prose";
			/** The marker the comment opens with. */
			readonly marker: Marker;
			/** The comment's text after the marker, joined across its lines. */
			readonly text: string;
	  }
	| {
			readonly kind: "code";
			/** The exact source text, dedented, without leading or trailing blank lines. */
			readonly code: string;
	  }
	| {
			readonly kind: "step";
			/** A `t.step` nested in the test, read the same way. */
			readonly test: ExampleTest;
	  };
// {}

/** A `Deno.test` or `t.step`, read for its page section. */
export interface ExampleTest {
	/**
	 * The test's name. A template literal's `${…}` placeholders are kept as
	 * written, e.g. `` `runs (${schedule})` `` reads `runs (${schedule})`.
	 */
	readonly name: string;
	/** Whether the test is registered with `ignore: true`. */
	readonly ignored: boolean;
	/**
	 * The issue numbers its name and the comments directly above it mention
	 * (`#189`), in order of first mention.
	 */
	readonly issues: readonly number[];
	/**
	 * The text of the comments directly above it, without their comment
	 * markers, e.g. a note on why it is pinned; `undefined` without any.
	 */
	readonly note: string | undefined;
	/**
	 * The header of the loop that registers it once per case, e.g.
	 * `for (const { schedule } of CASES)`, if any.
	 */
	readonly loop: string | undefined;
	/** The body's passages, in reading order. */
	readonly passages: readonly Passage[];
}

/** A test file read as an example. */
export interface Example {
	/** The file's repository path. */
	readonly file: string;
	/**
	 * The text of its leading doc comment, without the `*` margins and
	 * block tags such as `@module`; `undefined` without one.
	 */
	readonly doc: string | undefined;
	/** The directory names of the `@sekhmet/<dir>` packages it imports, sorted. */
	readonly packages: readonly string[];
	/** Its top-level code other than the tests (imports, helpers, constants), dedented. */
	readonly setup: string;
	/** Its tests, in source order. */
	readonly tests: readonly ExampleTest[];
}

/** Why a test file cannot be read as an example. */
export type ExampleError = {
	readonly kind: "unplaced-test";
	/** The 1-based line of the statement that registers a test the reader can't place. */
	readonly line: number;
};

/**
 * Describes an example error for a build log.
 *
 * @param error - The error
 * @returns What is wrong, and where
 */
export function describeExampleError(error: ExampleError): string {
	switch (error.kind) {
		case "unplaced-test": {
			return `line ${error.line}: a test is registered where an example can't show it; register it with a top-level Deno.test, a loop of them, or an awaited t.step in a test's body`;
		}
	}
}

const MARKER = /^\/\/[ \t]*(Given|When|Then):[ \t]*(.*?)\s*$/;

/** A marker comment's text continues on the `//` lines after it that start lowercase. */
const CONTINUATION = /^\/\/[ \t]*([a-z].*?)\s*$/;

/** The marker a {@linkcode MARKER} match names. */
function markerOf(word: string | undefined): Marker {
	if (word === "Given" || word === "When") return word;
	return "Then";
}

/** The `// {}` comment that closes a wrapped chain or union. */
const CLOSER = /^\/\/[ \t]*\{\}\s*$/;

/** The text of a comment without its `//` or `/* *\/` markers and margins. */
function commentText(comment: string): string {
	if (comment.startsWith("/*")) return docText(comment);
	return comment.replace(/^\/\/[ \t]?/, "").trimEnd();
}

/** The issue references a name or comment mentions, e.g. `#189`. */
const ISSUE = /#(\d+)\b/g;

/** Removes the common leading whitespace of `code`'s lines and its surrounding blank lines. */
export function dedent(code: string): string {
	const lines = code.split("\n").map((line) => line.trimEnd());
	while (lines.length > 0 && lines[0] === "") lines.shift();
	while (lines.length > 0 && lines.at(-1) === "") lines.pop();
	const margins = lines
		.filter((line) => line !== "")
		.map((line) => /^[ \t]*/.exec(line)?.[0].length ?? 0);
	// {}
	const margin = Math.min(...margins);
	return lines.map((line) => line.slice(margin)).join("\n");
}

/** The text of a `/** … *\/` comment, without its margins or block tags. */
function docText(comment: string): string {
	const lines = comment
		.replace(/^\/\*\*/, "")
		.replace(/\*\/$/, "")
		.split("\n")
		.map((line) => line.replace(/^\s*\* ?/, "").trimEnd());
	// {}
	const tag = lines.findIndex((line) => /^@\w+/.test(line));
	const body = tag === -1 ? lines : lines.slice(0, tag);
	return dedent(body.join("\n")).replace(
		/\{@link(?:code|plain)?\s+([^}\s|]+)(?:[\s|][^}]*)?\}/g,
		"`$1`",
	);
}

/** Every issue number `texts` mention, in order of first mention. */
function issuesIn(texts: readonly string[]): number[] {
	const issues = texts.flatMap((text) => {
		return [...text.matchAll(ISSUE)].map((match) => Number(match[1]));
	});
	return [...new Set(issues)];
}

/** The text of a `Deno.test` or `t.step` name argument, or `undefined` if it isn't one. */
function nameOf({
	node,
	text,
}: {
	node: ts.Node;
	text: string;
}): string | undefined {
	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
		return node.text;
	}
	if (ts.isTemplateExpression(node)) {
		return text.slice(node.getStart() + 1, node.end - 1);
	}
	return undefined;
}

/** A function whose body a test runs, with the name its first parameter binds. */
interface TestFunction {
	readonly body: ts.ConciseBody;
	readonly context: string | undefined;
	readonly name: string | undefined;
}

/** The name `node` binds, if it is a plain identifier. */
function identifierText(node: ts.Node | undefined): string | undefined {
	return node !== undefined && ts.isIdentifier(node) ? node.text : undefined;
}

/** Reads `node` as the function a test runs, if it is one with a body. */
function testFunction(node: ts.Node): TestFunction | undefined {
	if (
		ts.isArrowFunction(node) ||
		ts.isFunctionExpression(node) ||
		ts.isMethodDeclaration(node)
	) {
		if (node.body === undefined) return undefined;
		return {
			body: node.body,
			context: identifierText(node.parameters[0]?.name),
			name: ts.isArrowFunction(node) ? undefined : identifierText(node.name),
		};
	}
	return undefined;
}

/** A test registration's arguments: its name, whether it is ignored, and its function. */
interface Registration {
	readonly name: string;
	readonly ignored: boolean;
	readonly fn: TestFunction;
}

/**
 * Reads the arguments of `Deno.test` or `t.step` in any of their forms:
 * `(name, fn)`, `(name, options, fn)`, `(options, fn)`, `({ name, fn, … })`
 * and `(namedFunction)`.
 */
function registration({
	args,
	text,
	ignoredByCall,
}: {
	args: ts.NodeArray<ts.Expression>;
	text: string;
	ignoredByCall: boolean;
}): Registration | undefined {
	let name: string | undefined;
	let ignored = ignoredByCall;
	let fn: TestFunction | undefined;
	for (const arg of args) {
		const literal = nameOf({ node: arg, text });
		if (literal !== undefined) {
			name = literal;
			continue;
		}
		const direct = testFunction(arg);
		if (direct !== undefined) {
			fn = direct;
			continue;
		}
		if (!ts.isObjectLiteralExpression(arg)) continue;
		for (const property of arg.properties) {
			const key = identifierText(property.name);
			if (ts.isMethodDeclaration(property) && key === "fn") {
				fn = testFunction(property);
			}
			if (!ts.isPropertyAssignment(property)) continue;
			if (key === "name") name = nameOf({ node: property.initializer, text });
			if (key === "fn") fn = testFunction(property.initializer);
			if (key === "ignore") {
				ignored = property.initializer.kind === ts.SyntaxKind.TrueKeyword;
			}
		}
	}
	const resolved = name ?? fn?.name;
	if (resolved === undefined || fn === undefined) return undefined;
	return { name: resolved, ignored, fn };
}

/** The call a statement makes, through an `await` or `void`, if it is one. */
function callOf(statement: ts.Statement): ts.CallExpression | undefined {
	if (!ts.isExpressionStatement(statement)) return undefined;
	let expression: ts.Expression = statement.expression;
	while (ts.isAwaitExpression(expression) || ts.isVoidExpression(expression)) {
		expression = expression.expression;
	}
	return ts.isCallExpression(expression) ? expression : undefined;
}

/** Whether `callee` is `Deno.test`, and whether it is `Deno.test.ignore`; `undefined` if neither. */
function denoTestCallee(
	callee: ts.Expression,
): { ignored: boolean } | undefined {
	const path: string[] = [];
	let node: ts.Expression = callee;
	while (ts.isPropertyAccessExpression(node)) {
		path.unshift(node.name.text);
		node = node.expression;
	}
	if (!ts.isIdentifier(node) || node.text !== "Deno") return undefined;
	const [test, variant, ...rest] = path;
	if (test !== "test" || rest.length > 0) return undefined;
	if (variant === undefined || variant === "only") return { ignored: false };
	if (variant === "ignore") return { ignored: true };
	return undefined;
}

/** Whether `node`, or anything inside it, calls `Deno.test`. */
function registersTest(node: ts.Node): boolean {
	if (ts.isCallExpression(node) && denoTestCallee(node.expression)) return true;
	return (
		ts.forEachChild(node, (child) => registersTest(child) || undefined) ?? false
	);
}

/** A comment's range and text. */
interface Comment {
	readonly pos: number;
	readonly end: number;
	readonly text: string;
}

/** The comments from `pos` up to the next token. */
function commentsAt({ text, pos }: { text: string; pos: number }): Comment[] {
	return (ts.getLeadingCommentRanges(text, pos) ?? []).map((range) => {
		return {
			pos: range.pos,
			end: range.end,
			text: text.slice(range.pos, range.end),
		};
	});
}

/** The offset where the line holding `pos` starts. */
function lineStart({ text, pos }: { text: string; pos: number }): number {
	return text.lastIndexOf("\n", pos - 1) + 1;
}

/** Whether only whitespace precedes `pos` on its line. */
function opensLine({ text, pos }: { text: string; pos: number }): boolean {
	return text.slice(lineStart({ text, pos }), pos).trim() === "";
}

/** Whether the comment at `next` starts on the line right after the one `end` is on. */
function onNextLine({
	text,
	end,
	next,
}: {
	text: string;
	end: number;
	next: number;
}): boolean {
	return /^[ \t]*\r?\n[ \t]*$/.test(text.slice(end, next));
}

/**
 * The comments directly above a statement: the trailing run of `comments`
 * with no blank line between them and the statement, up to a `// {}` that
 * closes the code before it.
 */
function attached({
	text,
	comments,
	start,
}: {
	text: string;
	comments: readonly Comment[];
	start: number;
}): Comment[] {
	const run: Comment[] = [];
	let next = start;
	for (const comment of comments.toReversed()) {
		if (!onNextLine({ text, end: comment.end, next })) break;
		if (CLOSER.test(comment.text)) break;
		run.unshift(comment);
		next = comment.pos;
	}
	return run;
}

/** Reads a test's body into passages; a step it can't place is an error. */
function passagesOf({
	fn,
	text,
}: {
	fn: TestFunction;
	text: string;
}): Result<Passage[], ExampleError> {
	const { body } = fn;
	if (!ts.isBlock(body)) {
		return ok([
			{ kind: "code", code: dedent(text.slice(body.getStart(), body.end)) },
		]);
	}

	const passages: Passage[] = [];
	let cursor = body.getStart() + 1;
	const flush = (end: number): void => {
		const code = dedent(text.slice(cursor, end));
		if (code !== "") passages.push({ kind: "code", code });
	};

	/** Turns each marker comment in `comments` into prose, the code before it into code. */
	const readComments = (comments: readonly Comment[]): void => {
		for (let i = 0; i < comments.length; i++) {
			const comment = comments[i];
			if (comment === undefined) continue;
			const marker = MARKER.exec(comment.text);
			if (marker === null || !opensLine({ text, pos: comment.pos })) continue;
			flush(lineStart({ text, pos: comment.pos }));

			const lines = [marker[2] ?? ""];
			let last = comment;
			for (
				let next = comments[i + 1];
				next !== undefined;
				next = comments[i + 1]
			) {
				const continued = CONTINUATION.exec(next.text);
				if (continued === null || MARKER.test(next.text)) break;
				if (!onNextLine({ text, end: last.end, next: next.pos })) break;
				lines.push(continued[1] ?? "");
				last = next;
				i++;
			}
			passages.push({
				kind: "prose",
				marker: markerOf(marker[1]),
				text: lines.join(" "),
			});
			cursor = last.end;
		}
	};

	for (const statement of body.statements) {
		const comments = commentsAt({ text, pos: statement.pos });
		readComments(comments);

		const step = stepOf({ statement, context: fn.context, text });
		if (step === undefined) {
			if (registersTest(statement)) {
				return err(unplaced({ text, node: statement }));
			}
			continue;
		}
		if (!step.ok) return step;
		const above = attached({
			text,
			comments: comments.filter((comment) => comment.pos >= cursor),
			start: statement.getStart(),
		});
		flush(lineStart({ text, pos: above[0]?.pos ?? statement.getStart() }));
		passages.push({ kind: "step", test: step.value });
		cursor = statement.end;
	}

	const close = body.end - 1;
	const trailing = commentsAt({ text, pos: body.statements.end });
	readComments(trailing.filter((comment) => comment.end <= close));
	flush(close);
	return ok(passages);
}

/** The error for a test registered at `node`, which an example can't place. */
function unplaced({
	text,
	node,
}: {
	text: string;
	node: ts.Node;
}): ExampleError {
	const before = text.slice(0, node.getStart());
	return { kind: "unplaced-test", line: before.split("\n").length };
}

/** Reads `statement` as a `t.step` of the test whose context is `context`, if it is one. */
function stepOf({
	statement,
	context,
	text,
}: {
	statement: ts.Statement;
	context: string | undefined;
	text: string;
}): Result<ExampleTest, ExampleError> | undefined {
	const call = callOf(statement);
	if (call === undefined || context === undefined) return undefined;
	const callee = call.expression;
	if (
		!ts.isPropertyAccessExpression(callee) ||
		callee.name.text !== "step" ||
		!ts.isIdentifier(callee.expression) ||
		callee.expression.text !== context
	) {
		return undefined;
	}
	const found = registration({
		args: call.arguments,
		text,
		ignoredByCall: false,
	});
	if (found === undefined) return err(unplaced({ text, node: statement }));
	return readTest({ found, statement, text, loop: undefined });
}

/** The note a run of comments above a test makes, as one paragraph. */
function noteOf(comments: readonly Comment[]): string | undefined {
	if (comments.length === 0) return undefined;
	return comments.map((comment) => commentText(comment.text)).join("\n");
}

/** Reads a registered test into its name, flags and passages. */
function readTest({
	found,
	statement,
	text,
	loop,
}: {
	found: Registration;
	statement: ts.Statement;
	text: string;
	loop: string | undefined;
}): Result<ExampleTest, ExampleError> {
	const passages = passagesOf({ fn: found.fn, text });
	if (!passages.ok) return passages;
	const above = attached({
		text,
		comments: commentsAt({ text, pos: statement.pos }),
		start: statement.getStart(),
	});
	return ok({
		name: found.name,
		ignored: found.ignored,
		issues: issuesIn([found.name, ...above.map((comment) => comment.text)]),
		note: noteOf(above),
		loop,
		passages: passages.value,
	});
}

/** Reads `statement` as a top-level `Deno.test`, if it is one. */
function denoTestOf({
	statement,
	text,
	loop,
}: {
	statement: ts.Statement;
	text: string;
	loop: string | undefined;
}): Result<ExampleTest, ExampleError> | undefined {
	const call = callOf(statement);
	if (call === undefined) return undefined;
	const callee = denoTestCallee(call.expression);
	if (callee === undefined) return undefined;
	const found = registration({
		args: call.arguments,
		text,
		ignoredByCall: callee.ignored,
	});
	if (found === undefined) return err(unplaced({ text, node: statement }));
	return readTest({ found, statement, text, loop });
}

/** Reads a top-level loop whose body only registers tests, once per case. */
function loopOf({
	statement,
	text,
}: {
	statement: ts.Statement;
	text: string;
}): Result<ExampleTest[], ExampleError> | undefined {
	if (
		!ts.isForOfStatement(statement) &&
		!ts.isForInStatement(statement) &&
		!ts.isForStatement(statement)
	) {
		return undefined;
	}
	const body = statement.statement;
	const statements = ts.isBlock(body) ? body.statements : [body];
	const header = text.slice(statement.getStart(), body.getStart()).trim();
	const tests: ExampleTest[] = [];
	const perCase: string[] = [];
	for (const inner of statements) {
		const test = denoTestOf({ statement: inner, text, loop: header });
		if (test === undefined) {
			if (registersTest(inner)) return err(unplaced({ text, node: inner }));
			perCase.push(dedent(text.slice(inner.pos, inner.end)));
			continue;
		}
		if (!test.ok) return test;
		tests.push(test.value);
	}
	if (perCase.length === 0) return ok(tests);
	return ok(
		tests.map((test) => withPrelude({ test, prelude: perCase.join("\n\n") })),
	);
}

/**
 * A test with `prelude`, the code its loop runs per case before registering
 * it, leading its passages: merged into its leading code, if it has some.
 */
function withPrelude({
	test,
	prelude,
}: {
	test: ExampleTest;
	prelude: string;
}): ExampleTest {
	const [first, ...rest] = test.passages;
	if (first?.kind === "code") {
		return {
			...test,
			passages: [
				{ kind: "code", code: `${prelude}\n\n${first.code}` },
				...rest,
			],
		};
	}
	return {
		...test,
		passages: [{ kind: "code", code: prelude }, ...test.passages],
	};
}

/** The tests a top-level statement registers: one `Deno.test`, or a loop of them. */
function registeredBy({
	statement,
	text,
}: {
	statement: ts.Statement;
	text: string;
}): Result<ExampleTest[], ExampleError> | undefined {
	const single = denoTestOf({ statement, text, loop: undefined });
	if (single === undefined) return loopOf({ statement, text });
	if (!single.ok) return single;
	return ok([single.value]);
}

/** The leading `/** … *\/` comment of the file, if it opens the file before any code. */
function moduleDoc({
	file,
	text,
}: {
	file: ts.SourceFile;
	text: string;
}): Comment | undefined {
	const first = file.statements[0];
	const [comment] = commentsAt({ text, pos: 0 });
	if (comment === undefined || !comment.text.startsWith("/**")) {
		return undefined;
	}
	if (
		first !== undefined &&
		!ts.isImportDeclaration(first) &&
		!/@module\b/.test(comment.text)
	) {
		return undefined;
	}
	return comment;
}

/**
 * Reads a test file as an example. A file with no tests (a helper kept in a
 * `*.test.ts` file) reads as an example with none.
 *
 * @param source - The file's repository path and text
 * @returns The example, or where it registers a test it can't place: inside
 *   a helper, a conditional or a loop that does more than register tests
 */
export function parseExample(
	source: ExampleSource,
): Result<Example, ExampleError> {
	const { text } = source;
	const file = ts.createSourceFile(
		source.file,
		text,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS,
	);
	const doc = moduleDoc({ file, text });

	const packages = new Set<string>();
	const setup: string[] = [];
	const tests: ExampleTest[] = [];
	let setupStart: number | undefined;
	let setupEnd = 0;

	const closeSetup = (statement: ts.Statement): void => {
		if (setupStart === undefined) return;
		const above = attached({
			text,
			comments: commentsAt({ text, pos: statement.pos }),
			start: statement.getStart(),
		});
		const end = Math.max(
			setupEnd,
			lineStart({ text, pos: above[0]?.pos ?? statement.getStart() }),
		);
		setup.push(dedent(text.slice(setupStart, end)));
		setupStart = undefined;
	};

	for (const statement of file.statements) {
		if (
			(ts.isImportDeclaration(statement) ||
				ts.isExportDeclaration(statement)) &&
			statement.moduleSpecifier !== undefined &&
			ts.isStringLiteral(statement.moduleSpecifier)
		) {
			const dir = /^@sekhmet\/([\w-]+)/.exec(
				statement.moduleSpecifier.text,
			)?.[1];
			if (dir !== undefined) packages.add(dir);
		}

		const registered = registeredBy({ statement, text });
		if (registered === undefined) {
			if (registersTest(statement)) {
				return err(unplaced({ text, node: statement }));
			}
			if (setupStart === undefined) {
				setupStart = Math.max(doc?.end ?? 0, statement.pos);
			}
			setupEnd = statement.end;
			continue;
		}
		if (!registered.ok) return registered;
		closeSetup(statement);
		tests.push(...registered.value);
	}
	if (setupStart !== undefined) {
		setup.push(dedent(text.slice(setupStart, setupEnd)));
	}

	return ok({
		file: source.file,
		doc: doc === undefined ? undefined : docText(doc.text),
		packages: [...packages].sort(),
		setup: setup.filter((code) => code !== "").join("\n\n"),
		tests,
	});
}
