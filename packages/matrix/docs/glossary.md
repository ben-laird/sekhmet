---
kind: reference
---

# Glossary

The terms of `@sekhmet/matrix`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[main/mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and are not redefined here.

- **Matrix** (`matrix`): the function that expands a matrix definition into
  every case it describes, the Cartesian product of its dimensions.
- **Matrix definition** (`Matrix<T>`): a record mapping each key of a case to
  the array of values that key can take.
- **Dimension**: one key of a matrix definition together with its array of
  values. A dimension with no values leaves the product empty.
- **Case** (`MatrixCase`): one combination, a record holding one value from
  each dimension. Every case is a fresh, independent object, so mutating one
  leaves the others unchanged.
- **Cartesian product**: every combination of one value per dimension. The
  number of cases is the product of the dimension sizes.
- **Key-major order**: the order cases come out in. The first key varies
  slowest and the last key fastest, as in nested loops written in key order.
- **Empty case**: the single case, with no keys, that a definition with no
  dimensions expands to; it is the identity of the product.
