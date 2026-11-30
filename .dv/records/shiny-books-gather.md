---
type: feat!
packages:
  - "@sekhmet/schema"
---

Move SchemaIssue to @sekhmet/schema/issue and SchemaNode to @sekhmet/schema/node, each with constructors, predicates, accessors and unwraps; rename every SchemaNode kind with a Node suffix (Opaque() is now OpaqueNode()); the main parse and parseSync hand out main issues through toMainError
