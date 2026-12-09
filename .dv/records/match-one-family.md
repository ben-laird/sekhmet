---
type: feat
packages:
  - "@sekhmet/enum"
---

match takes a union of one enum family whose members disagree on their type parameters, and reads it as one enum: match(r)({ Ok, Err }) on a Result<X, A> | Result<X, B> types the Err arm's error as A | B, where it was a type error. One family means one set of kinds: a union of a Result and an Option is still rejected. New type: OneFamily<S>, which is S for one enum or a union of one family and never otherwise. Matching one enum, and generic receivers, are unchanged. (#316)
