import { assertEquals } from "@std/assert";
import { checkGlossary } from "./glossary.ts";
import type { Member } from "./workspace.ts";

/** A package the check reads. */
const MEMBER: Member = {
	dir: "packages/a",
	manifestPath: "packages/a/deno.json",
	manifestText: "",
	manifest: {
		name: "@sekhmet/a",
		publish: false,
		publishExclude: [],
		exports: {},
		workspace: [],
	},
};

Deno.test("checkGlossary passes a package with docs/glossary.md", () => {
	// Given: the package's glossary
	const files = new Map([["packages/a/docs/glossary.md", "# Glossary"]]);

	// When: checking the package
	const findings = checkGlossary({ member: MEMBER, files });

	// Then: there is nothing to report
	assertEquals(findings, [], "a package with a glossary should pass");
});

Deno.test("checkGlossary reports a package without one at the file to create", () => {
	// Given: a package with other docs but no glossary
	const files = new Map([["packages/a/docs/guide.md", "# Guide"]]);

	// When: checking the package
	const findings = checkGlossary({ member: MEMBER, files });

	// Then: the missing glossary is reported where it belongs
	assertEquals(
		findings,
		[
			{
				check: "glossary",
				file: "packages/a/docs/glossary.md",
				message:
					"package @sekhmet/a has no docs/glossary.md; add one (`kind: reference`) that defines the terms of its ubiquitous language",
			},
		],
		"the missing glossary should be reported",
	);
});
