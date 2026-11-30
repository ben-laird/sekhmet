/**
 * `sekhmet/room-to-breathe`: in a test file, an assertion and a doc-commented
 * constant each stand apart from the statement before them by a blank line.
 *
 * @module
 */

/** A comment in the source, line or block. */
type Comment = Deno.lint.LineComment | Deno.lint.BlockComment;

/** Matches a test module's file name, the only files the rule reads. */
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

/** Matches the specifier of `@std/assert` or a subpath, bare or `jsr:`. */
const ASSERT_MODULE = /^(?:jsr:\/?)?@std\/assert(?:@[^/]*)?(?:\/.*)?$/;

/** Matches a blank line in the whitespace between two statements. */
const BLANK_LINE = /\n[^\S\n]*\n/;

/** The message an offending statement is reported with. */
export const ROOM_TO_BREATHE_MESSAGE =
	"Leave a blank line between this statement and the one before it";

/** The hint an offending statement is reported with. */
export const ROOM_TO_BREATHE_HINT =
	"An assertion, or a constant with a doc comment, starts after a blank line; the comments leading it count as part of it";

/** The names a module binds to `@std/assert`'s exports. */
interface AssertBindings {
	/** Local names of imported assertion functions */
	readonly functions: ReadonlySet<string>;
	/** Local names of `import * as … from "@std/assert"` namespaces */
	readonly namespaces: ReadonlySet<string>;
}

/** Collects the local names a module binds to `@std/assert`'s exports. */
function assertBindings(program: Deno.lint.Program): AssertBindings {
	const functions = new Set<string>();
	const namespaces = new Set<string>();
	for (const statement of program.body) {
		if (
			statement.type !== "ImportDeclaration" ||
			statement.importKind === "type" ||
			!ASSERT_MODULE.test(statement.source.value)
		) {
			continue;
		}
		for (const specifier of statement.specifiers) {
			if (specifier.type === "ImportNamespaceSpecifier") {
				namespaces.add(specifier.local.name);
			}
			if (
				specifier.type === "ImportSpecifier" &&
				specifier.importKind === "value"
			) {
				functions.add(specifier.local.name);
			}
		}
	}
	return { functions, namespaces };
}

/** The expression a statement evaluates, seen through one `await`. */
function awaitedExpression(
	statement: Deno.lint.ExpressionStatement,
): Deno.lint.Expression {
	const { expression } = statement;
	if (expression.type === "AwaitExpression") return expression.argument;
	return expression;
}

/** Whether a statement calls an `@std/assert` assertion, awaited or not. */
function isAssertion({
	statement,
	bindings,
}: {
	statement: Deno.lint.Statement;
	bindings: AssertBindings;
}): boolean {
	if (statement.type !== "ExpressionStatement") return false;
	const call = awaitedExpression(statement);
	if (call.type !== "CallExpression") return false;
	const { callee } = call;
	if (callee.type === "Identifier") return bindings.functions.has(callee.name);
	return (
		callee.type === "MemberExpression" &&
		callee.object.type === "Identifier" &&
		bindings.namespaces.has(callee.object.name)
	);
}

/** Whether a statement declares (or exports) a `const`. */
function isConstant(statement: Deno.lint.Statement): boolean {
	const declaration =
		statement.type === "ExportNamedDeclaration"
			? statement.declaration
			: statement;
	return (
		declaration?.type === "VariableDeclaration" && declaration.kind === "const"
	);
}

/** Whether a comment is a doc comment: a block comment opening with `/**`. */
function isDocComment(comment: Comment): boolean {
	return comment.type === "Block" && comment.value.startsWith("*");
}

/**
 * Whether a comment is a `// {}` closer: the line that ends a wrapped method
 * chain or union, which belongs to the statement above it.
 */
function isCloser(comment: Comment): boolean {
	return comment.type === "Line" && comment.value.trim() === "{}";
}

/** Whether a comment lies wholly within a source range. */
function isWithin({
	comment,
	from,
	to,
}: {
	comment: Comment;
	from: number;
	to: number;
}): boolean {
	const [start, end] = comment.range;
	return start >= from && end <= to;
}

/**
 * The space between two neighbouring statements, read around their comments:
 * the comments leading the later one (those starting on a later line than
 * the earlier one ends), and the whitespace from the end of the earlier one,
 * or of a comment trailing it (on its line, or a `// {}` closer right under
 * it), to the first of those.
 */
interface Gap {
	/** Where the gap's whitespace starts */
	readonly from: number;
	/** Where the later statement starts, counting its leading comments */
	readonly to: number;
	/** The comments leading the later statement */
	readonly leading: readonly Comment[];
}

/** Measures the {@linkcode Gap} between `previous` and `statement`. */
function gapBetween({
	previous,
	statement,
	comments,
	text,
}: {
	previous: Deno.lint.Statement;
	statement: Deno.lint.Statement;
	comments: readonly Comment[];
	text: string;
}): Gap {
	const [, previousEnd] = previous.range;
	const [statementStart] = statement.range;
	const between = comments.filter((comment) => {
		return isWithin({ comment, from: previousEnd, to: statementStart });
	});
	const closers = between.filter((comment, index) => {
		return isCloser(comment) && between.slice(0, index).every(isCloser);
	});
	const leading = between.filter((comment) => {
		return (
			!closers.includes(comment) &&
			text.slice(previousEnd, comment.range[0]).includes("\n")
		);
	});
	const trailing = between.filter((comment) => !leading.includes(comment));
	return {
		from: Math.max(previousEnd, ...trailing.map(({ range }) => range[1])),
		to: leading[0]?.range[0] ?? statementStart,
		leading,
	};
}

/**
 * The `sekhmet/room-to-breathe` rule. In a `*.test.*` module, a statement
 * that calls an `@std/assert` assertion (matched by the names the module
 * imports it under), and a `const` declaration carrying a doc comment, need a
 * blank line between them and the statement before them in the same block.
 * The gap runs from the end of that statement to the first comment leading
 * this one, so a `// Then:` directly above an assertion is part of it. The
 * first statement of a block is exempt. The fix inserts the blank line when
 * the statement starts on a line of its own.
 */
export const roomToBreathe: Deno.lint.Rule = {
	create(context) {
		if (!TEST_FILE.test(context.filename)) return {};
		const { text, ast } = context.sourceCode;
		const bindings = assertBindings(ast);
		const comments = context.sourceCode.getAllComments();

		const needsRoom = ({
			statement,
			leading,
		}: {
			statement: Deno.lint.Statement;
			leading: readonly Comment[];
		}): boolean => {
			if (isAssertion({ statement, bindings })) return true;
			return isConstant(statement) && leading.some(isDocComment);
		};

		const report = ({
			statement,
			gap,
		}: {
			statement: Deno.lint.Statement;
			gap: Gap;
		}): void => {
			const lineStart = text.lastIndexOf("\n", gap.to - 1) + 1;
			const data: Deno.lint.ReportData = {
				range: statement.range,
				message: ROOM_TO_BREATHE_MESSAGE,
				hint: ROOM_TO_BREATHE_HINT,
			};
			if (lineStart > gap.from) {
				data.fix = (fixer) => {
					return fixer.insertTextBeforeRange([lineStart, lineStart], "\n");
				};
			}
			context.report(data);
		};

		const check = (statements: readonly Deno.lint.Statement[]): void => {
			for (const [index, statement] of statements.entries()) {
				const previous = statements[index - 1];
				if (previous === undefined) continue;
				const gap = gapBetween({ previous, statement, comments, text });
				if (!needsRoom({ statement, leading: gap.leading })) continue;
				if (BLANK_LINE.test(text.slice(gap.from, gap.to))) continue;
				report({ statement, gap });
			}
		};

		return {
			Program: (node) => check(node.body),
			BlockStatement: (node) => check(node.body),
			StaticBlock: (node) => check(node.body),
			SwitchCase: (node) => check(node.consequent),
		};
	},
};
