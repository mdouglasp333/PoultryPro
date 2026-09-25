---
name: Workspace TypeScript references
description: Dependent typechecks may read stale declaration output after shared-library source changes.
---

When a shared workspace library changes, rebuild the referenced libraries before assessing type errors in the API server or web app.

**Why:** Dependent projects resolve emitted declarations from project references; a direct typecheck can claim new fields do not exist even while the source has them. Rebuilding the referenced libraries resolves those false positives. The overall app and server typechecks can still contain unrelated pre-existing failures.

**How to apply:** Run the TypeScript build for changed shared libraries first, then run the dependent typechecks and distinguish errors in changed files from unrelated errors.