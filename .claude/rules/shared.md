---
paths:
  - "packages/shared/**"
---
# The shared package

- Holds what the API and its clients must agree on: closed lists (`constants/`), answers of the API (`contracts/`), and formats both ends compute (`helpers/`).
- Not a drawer for common helpers. If only one app uses it, it belongs in that app.
- Imports nothing but itself, because it runs in the browser, in Node and in tests.
- Node runs these files without a build, so only types it can strip: no `enum`, no parameter properties, imports end in `.ts`.
- Contracts use `Date`; clients read them through `Json<T>`, where dates are strings.
- Changing a contract is changing the public API. Add fields freely; removing or renaming one breaks clients already open in a browser during a release, so do it in two releases.
