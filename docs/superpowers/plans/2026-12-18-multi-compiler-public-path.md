# MultiCompiler Public Path Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route Web compiler assets correctly when services share or overlap public path prefixes, and refresh routing after recompilation.

**Architecture:** Keep one existing `Service` per Web compilation. Sort services by descending public path length and rebuild the list when the server context receives a new non-null Stats object. Reuse `Service.respond()` for file existence and response handling.

**Tech Stack:** TypeScript, Rspack 2.x, Koa 3, Node.js native test runner, existing project dependencies.

**Spec:** `docs/superpowers/specs/2026-12-18-multi-compiler-public-path-design.md`

## Global Constraints

- Do not add dependencies, public options, or public API changes.
- Keep one Service per Web compilation.
- Allow duplicate public paths; do not merge or reject them.
- Preserve compiler order for equal-length public paths.
- Try longer public path prefixes before shorter ones.
- Keep the last valid services while `context.stats` is null.
- Rebuild services only when a different non-null Stats object becomes current.
- Keep function-valued Web `publicPath` rejection unchanged.
- Do not modify `Service.respond()`, `getPaths()`, or public path normalization unless a test proves it necessary.
- Preserve existing comments, formatting, and project code style.

## Review Focus

- Two services with the same public path but distinct files must both be reachable; test this in Task 1.
- A broad prefix must not shadow a more-specific prefix; test this in Task 1.
- A missing file in an earlier service must allow the next same-prefix service to respond; cover this in Task 1.
- A new Stats object must replace stale output path/public path mappings; test this in Task 2.
- A null Stats value during invalidation must not erase the last valid service list; cover this in Task 2 if the existing test harness can observe the invalidation window without timing-sensitive sleeps.

---

### Task 1: Order services by public path specificity

**Files:**
- Modify: `src/server/dev/middleware.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Consumes: existing `getFileServices(context, stats): FileService[]`.
- Preserves: `FileService = [publicPath: string, service: Service]` and `Service.respond(context, pathname, publicPath): Promise<boolean>`.

- [ ] **Step 1: Add a failing integration test** named `MultiCompiler serves shared public paths and prefers the most specific prefix`.
  - Create a MultiCompiler with multiple Web children and separate output directories.
  - Give two Web children the same `/assets/` public path but different output filenames.
  - Give another Web child the broader `/` public path and an output filename that overlaps one URL under `/assets/`.
  - Assert that each non-conflicting same-prefix asset is served by its owning child, and that the overlapping URL is served by the `/assets/` child rather than the `/` child.
- [ ] **Step 2: Run `pnpm test:multi-compiler`** and confirm the overlap assertion fails because services currently retain compiler order.
- [ ] **Step 3: Sort the services** in `getFileServices()` by descending `publicPath.length`. Rely on stable Array.prototype.sort() to retain compiler order for equal prefixes; do not add a tie-breaker or duplicate-path special case.
- [ ] **Step 4: Run `pnpm test:multi-compiler`** and confirm the new integration test and existing MultiCompiler tests pass.
- [ ] **Step 5: Commit** the test and implementation as `fix: prioritize specific public paths`.

### Task 2: Refresh services when compilation Stats changes

**Files:**
- Modify: `src/server/dev/middleware.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Consumes: `Context.stats: UnionStats | null` and existing `getFileServices(context, stats): FileService[]`.
- Preserves: the initial `getFileServicesAsync(context)` behavior and Koa middleware signature.

- [ ] **Step 1: Add a failing integration test** named `MultiCompiler refreshes file services after recompilation`.
  - Start the existing mixed Node/Web test compiler and wait for the initial compilation.
  - Change the Web child's output directory and public path, then trigger the existing exposed `invalidate(callback)` method.
  - Wait for the next `onCompilationDone` notification without using a fixed sleep.
  - Assert that the asset is served at the new public path and that the stale service mapping is no longer used.
- [ ] **Step 2: Run `pnpm test:multi-compiler`** and confirm the request at the new public path is not served by the stale service list.
- [ ] **Step 3: Refresh the closure's services** in `middleware()` when `context.stats` is non-null and differs by identity from the last Stats object used to build services. Keep the previous services when Stats is null.
- [ ] **Step 4: Run `pnpm test:multi-compiler`** and confirm all focused tests pass.
- [ ] **Step 5: Run `pnpm lint`** and confirm TypeScript has no errors.
- [ ] **Step 6: Commit** the test and implementation as `fix: refresh file services after compilation`.

## Final Verification

- [ ] Run `pnpm test:multi-compiler`.
- [ ] Run `pnpm test`.
- [ ] Run `pnpm lint`.
- [ ] Inspect the diff and confirm only the planned middleware and test changes were made.
- [ ] Run the Ponytail over-engineering review; remove no code unless it was introduced by this plan and is genuinely unnecessary.
