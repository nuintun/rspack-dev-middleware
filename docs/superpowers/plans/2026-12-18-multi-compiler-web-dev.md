# MultiCompiler Web Development Middleware Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep Node and Web compilers in one MultiCompiler watch while limiting dev middleware and HMR behavior to Web compilers.

**Architecture:** Add one internal helper that selects child compilers by `compiler.platform.web`. Use it for dev filesystem setup, write-to-disk hooks, public-path validation, and HMR setup; filter Web stats only when generating HTTP file-service paths. Keep MultiCompiler watch and aggregate compilation hooks unchanged.

**Tech Stack:** TypeScript, Rspack 2.x, Koa 3, Node.js native test runner, existing project dependencies. Regression tests are JavaScript `.mjs` files so they run on the package's Node.js 18 minimum.

**Spec:** `docs/superpowers/specs/2026-12-18-multi-compiler-web-dev-design.md`

## Global Constraints

- Do not add dependencies or public options.
- Preserve the existing public middleware and Expose API.
- Keep exactly one `MultiCompiler.watch()` call for a MultiCompiler.
- Node compilers must not receive the middleware memfs, writeToDisk hooks, HMR plugins, or injected HMR client.
- Keep aggregate MultiStats callbacks and logging unchanged.
- Use `compiler.platform.web`, not `options.target`, to identify Web compilers.
- Preserve existing formatting and comments; do not introduce `any` or non-null assertions.

## Review Focus

- A MultiCompiler with Node first and Web second must not accidentally select the first child as the only dev compiler.
- A MultiCompiler with Web first and Node second must not leak Node output into file services.
- A Node compiler with function-valued `output.publicPath` must not be rejected by Web-only validation.
- A Web compiler with function-valued `output.publicPath` must still be rejected.
- A mixed compilation must keep aggregate MultiStats available to callbacks while only Web compilation output is served.

---

### Task 1: Add Web compiler selection and scope dev filesystem behavior

**Files:**
- Modify: `package.json` (add the dedicated `test:multi-compiler` script)
- Modify: `src/server/utils.ts`
- Modify: `src/server/dev/utils/setupOutputFileSystem.ts`
- Modify: `src/server/dev/utils/setupWriteToDisk.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Produces: `getWebCompilers(compiler: UnionCompiler): rspack.Compiler[]`, returning only children whose `compiler.platform.web` is true (or the single compiler when it is Web).

- [ ] **Step 1: Write failing regression tests** for mixed Node/Web compiler behavior:
  - Web compiler receives the middleware-provided filesystem.
  - Node compiler retains its original output filesystem.
  - `writeToDisk` hook is registered for Web but not Node.
  - function-valued `publicPath` is rejected for Web and ignored for Node.
- [ ] **Step 2: Run the focused test** with `pnpm test:multi-compiler`; confirm failures reflect the current all-compiler setup.
- [ ] **Step 3: Implement `getWebCompilers`** in `src/server/utils.ts`; use it in `assertPublicPath`, `setupOutputFileSystem`, and `setupWriteToDisk`.
- [ ] **Step 4: Run the focused test** and confirm all assertions pass.
- [ ] **Step 5: Run `pnpm lint`** and confirm TypeScript has no errors.

### Task 2: Restrict HMR and served output to Web

**Files:**
- Modify: `src/server/hot/Socket.ts`
- Modify: `src/server/dev/utils/paths.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Consumes: `getWebCompilers(compiler: UnionCompiler): rspack.Compiler[]` from Task 1.
- Preserves: `getPaths(stats: UnionStats): PathsItem[]` signature and aggregate stats behavior.

- [ ] **Step 1: Add failing tests** proving only Web receives HMR filename overrides, HMR plugin/client entry injection, and Web-only file-service paths.
- [ ] **Step 2: Run the focused test** and confirm it fails because current code processes all children.
- [ ] **Step 3: Filter HMR setup** in `Socket` to `getWebCompilers(compiler)`; filter `getPaths` using `compilation.compiler.platform.web`.
- [ ] **Step 4: Run `pnpm test:multi-compiler` and confirm it passes.
- [ ] **Step 5: Verify aggregate stats are unchanged**: `onCompilationDone` still receives the original MultiStats with both child stats.

### Task 3: Verify unified watch and regression behavior

**Files:**
- Modify: `tests/multi-compiler.test.mjs` (regression coverage)
- No production changes expected in `src/server/dev/utils/setupWatching.ts` or `src/server/dev/utils/setupHooks.ts`.

**Interfaces:**
- Preserves: `setupWatching` continues calling `compiler.watch(watchOptions, errorHandler)` once for the original MultiCompiler.
- Preserves: `setupHooks` continues listening to aggregate MultiCompiler hooks.

- [ ] **Step 1: Add integration assertions** that both child compilers complete under the same watcher and that the middleware exposes only Web assets.
- [ ] **Step 2: Run `pnpm test:multi-compiler`** and confirm the integration test passes.
- [ ] **Step 3: Run the full project verification:** `pnpm test`, `pnpm lint`, and `pnpm build`.
- [ ] **Step 4: Inspect the final diff** for API changes, accidental Node compiler mutations, and unrelated formatting changes.
- [ ] **Step 5: Run the Ponytail review** and remove any unnecessary code introduced by the implementation.

## Execution status

- Implemented the Web compiler selector and applied it to output filesystem setup, write-to-disk hooks, public-path validation, and HMR setup.
- Added integration coverage for Node disk output, Web memfs output, Web-only HTTP serving, Web-only write-to-disk filtering, aggregate MultiStats callbacks, HMR output filename isolation, and platform-scoped public-path validation.
- Preserved the existing MultiCompiler watch and aggregate hooks without production changes.
- **Verification pending:** this execution environment cannot resolve GitHub or clone the repository, and has no local dependency workspace. The regression suite, `pnpm lint`, and full build have not been run here. Run `pnpm test:multi-compiler` and `pnpm lint` in a checkout before merging.
