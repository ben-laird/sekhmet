# @sekhmet/docs-site

The VitePress docs site. `deno task docs:assemble` (`main.ts`) reads the
repository's markdown and tests and writes the site's pages into
`content/`, which is generated and ignored by git; VitePress builds the site
from there (`.vitepress/config.mts`).

```sh
deno task docs:dev     # serve locally, previewing unpublished packages
deno task docs:build   # build the deployed site into .vitepress/dist
```

`docs:dev` (`dev.ts`) assembles, starts `vitepress dev` (its arguments go
there, such as `--port 5174`), and watches the repository: a change to any
file the assembler reads (`src/sources.ts`) re-assembles the content, so
VitePress hot-updates the changed pages. Changes settle for 300 ms first, so
a branch switch or merge assembles once, and changes during an assembly
queue at most one more (`src/rerun.ts`). Each re-assembly logs one line
naming what triggered it, then each page it wrote or removed with the URL to
open, such as `  wrote    http://localhost:5173/sekhmet/atum/transactions`;
a failed one, such as a dead link, logs its errors and the server keeps
running. VitePress reads the sidebar and nav
(`content/site.json`) only when it starts, so a re-assembly that changes them,
such as a new page or a new `#` title, restarts VitePress on the same port
(`src/supervise.ts`). Ctrl-C stops VitePress and the watcher, with
VitePress's exit code, even mid-restart.

## What an assembly prints

`deno task docs:assemble` prints a summary line, such as
`assembled 98 pages into …/content/ (wrote 2 files, removed 1)`, then the
pages it changed (`src/change-report.ts`):

```txt
  wrote    /sekhmet/atum/transactions
  removed  /sekhmet/job/old
  not pages: wrote site.json
```

A page's URL is routed as VitePress routes it: `index.md` is its folder's URL
(`enum/index.md` is `/sekhmet/enum/`), and any other page drops `.md`, since
the site has clean URLs. The base and `cleanUrls` live in
`src/site-config.ts`, which `.vitepress/config.mts` reads too, so the two
can't drift apart. Files that aren't pages, such as `site.json`, share one
line. The list stops after 20 pages with `and N more`.

`docs:assemble` serves nothing, so it prints paths under the base; prefix
the address of a running server to open one. `docs:dev` prints full URLs on
the address VitePress's own `Local:` line gives, so they carry the port it
picked when the one asked for is taken; until that line appears (and again
during a restart), it prints paths too. Its first assembly, before VitePress
starts, prints paths like `docs:assemble`.

## Checks and deployment

`deno task docs:assemble --check` plans the deployed site and the preview
without writing either, and `deno task ci` runs it (the Docs Site step). It
fails on unreadable frontmatter, an unknown `kind`, a test that can't be shown
as an example, and a link to a page the site doesn't have (`src/dead-links.ts`,
which resolves links as VitePress does). It builds nothing, so what only a
VitePress build finds, such as a dead link in raw HTML, fails `ci.yml`'s
"Build the docs site" step instead, on the pull request: the `ci` check runs
`deno task docs:build` after the gate.

The `Docs` workflow (`.github/workflows/docs.yml`) deploys the site to GitHub
Pages with each release, not each merge: `release.yml` calls it after a
successful run, a no-op included, with the commit that run released, so the
site never describes a pending Record. A change merged without a Record
(docs, refactors) reaches the site with the next run, and so does a version
that was tagged but failed to publish, which JSR lacks until a forced release
run publishes it. Run it by hand to
redeploy: with no `ref` input it builds the newest commit on `main` with no
pending Record (no `*.md` file in its `.dv/records/`); a `ref` builds that
commit instead.

## What becomes a page

- The root `README.md` is the home page, and the root glossary
  (`docs/glossary.md`) a top-level page.
- Each package's `README.md` and `docs/*.md` become its section, with a
  sidebar grouped by each page's Diátaxis `kind` (CONTRIBUTING.md,
  "Documenting your change").
- **Test files become literate Examples pages.** The root `tests/e2e/*.test.ts`
  are Scenarios and `tests/integration/*.test.ts` are Compositions, under a
  top-level Examples section; each package's `tests/*.test.ts` sit in its own
  section. Unit tests, `tests/support/` and files with no `Deno.test` (helpers
  kept in a `*.test.ts` file) get no page. A package's sidebar links its own
  examples and every root example that imports `@sekhmet/<package>`.

Unpublished packages (`"publish": false`) are left out unless the run is
passed `--include-unpublished`, as `docs:dev` does; then each of their pages
opens with a "Prototype" warning. The same holds for a root example that
imports only unpublished packages.

## How a test reads as a page

`src/example.ts` parses each test file with the TypeScript compiler's parser
(`npm:typescript`, syntax only), so strings, template literals and comments
never confuse where a statement or comment starts; `src/example-page.ts`
renders the page. Code on the page is the test's exact source, sliced by
position and dedented, never reprinted.

- The file's leading `/** … */` comment is the page's introduction, and the
  first clause of its first sentence (up to a colon or semicolon) its title;
  without one, the title comes from the file name.
- Imports, helpers and constants outside the tests go in a collapsed Setup
  block.
- Each `Deno.test` and `t.step` name is a heading, steps nested under their
  test. A test registered in a top-level loop says which loop. Comments
  directly above a test (no blank line between) are a note under its
  heading; a comment separated by a blank line stays in the Setup code.
- In a test body, each `// Given:`, `// When:` or `// Then:` comment becomes
  a bold-led line of prose (**Given** an app lifetime), followed by the code
  up to the next marker. The prose runs on over the `//` lines right after the
  marker that start lowercase; any other comment is a why-comment and stays
  in the code. Code before a test's first marker is collapsed as its Setup.
- A test registered with `ignore: true` gets a "Known bug" callout linking
  each issue (`#189`) its name or the comment directly above it mentions.
- A test the reader can't place (registered inside a helper or a
  conditional) fails the run, naming the file and line.

The modules are pure: `main.ts` reads the files and writes the pages, and
everything between is unit-tested next to its source.
