---
type: feat
packages:
  - "@sekhmet/primordials"
---

Add @sekhmet/primordials/seal: sealer<T>() makes a Sealer, a frozen { seal, unseal } pair over a private brand of its own. seal(value) returns a Sealed box, frozen and with no own properties; unseal(box) returns the sealed value for a box that sealer made, and undefined for anything else: a forged object, a Proxy of a real box, another sealer's or another copy's box, or one built through box.constructor. sealed is the registered symbol Symbol.for("@sekhmet/sealed@1") a value holds its one box under. sealInto({ target, box }) puts a box in a value's slot, the sealed key, as a property that can't be written, redefined or deleted (TypeScript's readonly doesn't stop a write at run time). It is how a package keeps its intrinsics out of reach of the values it hands out (#357)
