---
type: feat
packages:
  - "@sekhmet/primordials"
---

Add @sekhmet/primordials/seal: sealer<T>() makes a Sealer, a frozen { seal, unseal } pair over a private brand of its own. seal(value) returns a Sealed box, frozen and with no own properties; unseal(box) returns the sealed value for a box that sealer made, and undefined for anything else: a forged object, a Proxy of a real box, another sealer's or another copy's box, or one built through box.constructor. sealed is the registered symbol Symbol.for("@sekhmet/sealed@1") a value holds its one box under. It is how a package keeps its intrinsics out of reach of the values it hands out (#357)
