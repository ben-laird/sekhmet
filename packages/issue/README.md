# @sekhmet/issue

Issues that describe a problem. An `Issue` is one occurrence of something
going wrong: a permanent `code`, a `message`, an optional `hint` and `docs`
link, and its value, the typed facts about the problem. An issue never
changes: it is a description, and getting past the problem is the job of the
code that holds it.

It answers "what goes inside a panic?", and inside an `Err`. It was inspired
by Erika Florist's
[What's in a good error](https://erika.florist/articles/gooderrors/).

## Install

The package is published on [JSR](https://jsr.io/@sekhmet/issue).

```sh
deno add jsr:@sekhmet/issue
```

For Node.js, Bun and other npm-compatible runtimes, install through JSR's npm
compatibility layer:

```sh
npx jsr add @sekhmet/issue      # npm
pnpm dlx jsr add @sekhmet/issue # pnpm
yarn dlx jsr add @sekhmet/issue # yarn
bunx jsr add @sekhmet/issue     # bun
```

## Example

```ts
import { issue } from "@sekhmet/issue/issue";
import { assertEquals } from "@std/assert";

const notFound = issue({
	value: { path: "app.json" },
	code: "config/NotFound",
	message: "No config file at `app.json`.",
	hint: "Create one, or run with the default config.",
});

const loadFailed = notFound.wrap({
	code: "config/LoadFailed",
	message: "Couldn't load the config.",
});

assertEquals(
	notFound.value().path,
	"app.json",
	"the issue should hold its typed facts",
);

assertEquals(
	loadFailed.render(),
	[
		"config/LoadFailed: Couldn't load the config.",
		"caused by config/NotFound: No config file at `app.json`.",
		"  hint: Create one, or run with the default config.",
	].join("\n"),
	"the rendered issue should print its cause after it",
);
```

## API

There is no root export. Import the feature, `@sekhmet/issue/issue`, for
method chaining, or its `/mini` barrel (and `/mini/<module>`) for
tree-shakable free functions.

| Export                                          | Does                                                    |
| ----------------------------------------------- | ------------------------------------------------------- |
| `issue({ value, code, message, hint?, docs? })` | a new `Issue<T>`                                        |
| `code`, `message`, `hint`, `docs`               | read the wording                                        |
| `value`                                         | read the value, the typed facts about the problem       |
| `wrap(issue, wording)`                          | a new issue whose value holds the issue as its `cause`  |
| `render`                                        | the issue and its chain of causes, as text for a person |
| `raiseToPanic(issue, { message? })`             | panics, named after the code, with the issue as cause   |
| `toPanic(issue, { message? })`                  | the panic `raiseToPanic` throws, returned, not thrown   |
| `isIssue(value)`                                | whether a value is an issue, from any copy, by shape    |
| `readIssue(value)`                              | a value read once as an issue (a snapshot), or nothing  |

A `Recovery`, a typed repair for getting past a problem, lives in
`@sekhmet/breaker` until `@sekhmet/effect` covers it
([#164](https://github.com/ben-laird/sekhmet/issues/164)).

## Learn more

- **Tutorial:** [Getting started](./docs/getting-started.md) describes a
  missing config file as an issue, wraps it in a load failure, renders the
  chain, and carries it in an `Err` (step 3).
- **How-to guides:** [Recipes](./docs/recipes.md) for making an issue a
  panic's cause, reading a wrapped issue's cause, telling whether a value is
  an issue, and rendering an issue for a person.
- **Explanation:** [Concepts](./docs/concepts.md) covers what an issue is,
  why it has no state, why it is covariant, why a cause lives in the value,
  and why severity is not on the issue.
- **Reference:** the [API reference on JSR](https://jsr.io/@sekhmet/issue/doc)
  documents every export.

The guides are also on the
[docs site](https://ben-laird.github.io/sekhmet/issue/).

## Design record

The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/issue.md)
keeps the history of the package's design decisions and the alternatives they
replaced.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/issue/LICENSE.md).
