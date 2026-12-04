---
type: feat!
packages:
  - "@sekhmet/schema"
---

The package's panics carry an issue from @sekhmet/issue as their cause, and are named after its code: Panic (schema/UncopyableSubclass) from annotate, (schema/SubclassView) from main's Schema.fromMiniView, which threw a TypeError, (schema/AsyncGuard) from a guard made by is, (schema/InvalidViewKey) from viewed, (schema/MissingToIssue) from toStandard's validate, (schema/InvalidDivisor) from bigint's and number's multipleOf, (schema/AmbiguousWords) from stringbool, and (schema/InvalidWord) from stringbool given a word that isn't a string, which threw a TypeError. The facts the cause held are the issue's value ({ members }, { schema }, { key }, { error }, { divisor }, { words }, { word }); read them with readIssue(panic.cause). The expect… and unwrap… functions of SchemaIssue, SchemaNode and ParseSyncError panic with Panic (enum/UnexpectedVariant), whose issue holds { expected, actual, cause? }, where the cause was the value. A multipleOf divisor that isn't a number or bigint panics without running its conversions. Schema now depends on @sekhmet/issue. (#164)
