/**
 * Exercises `@sekhmet/issue`: an issue built, read and wrapped, and `render`
 * over a wrapped chain, through its main entrypoint, its mini barrel and its
 * single-module paths.
 *
 * @module
 */

import { issue } from "@sekhmet/issue/issue";
import { issue as miniIssue, value } from "@sekhmet/issue/issue/mini";
import { code } from "@sekhmet/issue/issue/mini/accessors";
import { Issue } from "@sekhmet/issue/issue/mini/core";
import { render } from "@sekhmet/issue/issue/mini/render";
import { wrap } from "@sekhmet/issue/issue/mini/transform";
import { expectEqual } from "../check.ts";

function notFound(path: string): Issue<string> {
	return miniIssue({
		value: path,
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: "Create one.",
	});
}

function exerciseMain(): void {
	const subject = issue({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});
	const wrapped = subject.wrap({ code: "config/LoadFailed", message: "No." });
	expectEqual({
		label: "main Issue reads, wraps and renders",
		actual: [
			subject.value(),
			subject instanceof Issue,
			wrapped.value().cause === subject,
			wrapped.render(),
		],
		expected: [
			"app.json",
			true,
			true,
			"config/LoadFailed: No.\ncaused by config/NotFound: No config file.",
		],
	});
}

function exerciseMini(): void {
	const cause = notFound("app.json");
	const top = wrap(cause, { code: "config/LoadFailed", message: "No config." });
	expectEqual({
		label: "render follows a wrapped chain",
		actual: [
			render(top),
			code(top),
			value(top).cause === cause,
			cause instanceof Issue,
		],
		expected: [
			[
				"config/LoadFailed: No config.",
				"caused by config/NotFound: No config file at `app.json`.",
				"  hint: Create one.",
			].join("\n"),
			"config/LoadFailed",
			true,
			true,
		],
	});
}

/** Runs the exercise. */
export function exercise(): void {
	exerciseMain();
	exerciseMini();
}
