# MultiCompiler Public Path Routing Implementation Plan

> **For agentic workers:** Use the repository's established test-first workflow. Keep each task small and verify it before proceeding.

**Goal:** Route Web compiler assets correctly when services share or overlap public path prefixes, and keep routing current when the effective compilation paths change.

**Architecture:** Keep one existing `Service` per Web compilation. Sort services by descending public path length. On a new Stats object, compare the effective `[outputPath, publicPath]` list with the current list and rebuild services only when that list changes. Reuse `Service.respond()` for file existence and response handling.

**Tech Stack:** TypeScript, Rspack, Koa, Node.js native test runner, existing project dependencies.

**Spec:** `docs/superpowers/specs/2026-12-18-multi-compiler-public-path-design.md`

## Global Constraints

- Do not add dependencies, public options, or public API changes.
- Keep one Service per Web compilation.
- Allow duplicate public paths; do not merge or reject them.
- Preserve compiler order for equal-length public paths.
- Try longer public path prefixes before shorter ones.
- Treat `output.path` as stable during a watch session.
- Account for compilation-resolved public paths changing when templates use values such as `[hash]` or `[fullhash]`.
- Keep the last valid services while `context.stats` is null.
- Rebuild services only when the effective ordered `[outputPath, publicPath]` list changes, not merely because Stats identity changes.
- Keep function-valued Web `publicPath` rejection unchanged.
- Do not modify `Service.respond()`, path normalization, or public interfaces unless a test proves it necessary.
- Preserve existing comments, formatting, and project code style.

## Review Focus

- Two services with the same public path but distinct files must both be reachable.
- A broad prefix must not shadow a more-specific prefix.
- A missing file in an earlier service must allow the next same-prefix service to respond.
- A compilation using a hash-based public path must update its effective route after recompilation changes the hash.
- A new Stats object with unchanged effective paths must not trigger unnecessary service reconstruction.
- Invalidation must retain the last valid routing state until new Stats are available.

---

### Task 1: Order services by public path specificity

**Files:**
- Modify: `src/server/dev/middleware.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Consumes: existing `getFileServices(context, stats): FileService[]`.
- Preserves: `FileService = [publicPath: string, service: Service]` and `Service.respond(context, pathname, publicPath): Promise<boolean>`.

- [ ] Add an integration test named `MultiCompiler serves shared public paths and prefers the most specific prefix`.
  - Create a MultiCompiler with multiple Web children and separate output directories.
  - Give two Web children the same `/assets/` public path but different output filenames.
  - Give another Web child the broader `/` public path and an output filename that overlaps one URL under `/assets/`.
  - Assert that each non-conflicting same-prefix asset is served by its owning child, and that the overlapping URL is served by the `/assets/` child rather than the `/` child.
- [ ] Run `pnpm test:multi-compiler` and confirm the overlap assertion fails before the fix.
- [ ] Sort services by descending `publicPath.length). Rely on stable `Array.prototype.sort()` to retain compiler order for equal prefixes; do not add a tie-breaker or duplicate-path special case.
- [ ] Run `pnpm test:multi-compiler` and confirm the new integration test and existing MultiCompiler tests pass.
- [ ] Commit as `fix: prioritize specific public paths`.

### Task 2: Refresh routing only when effective paths change

**Files:**
- Modify: `src/server/dev/middleware.ts`
- Test: `tests/multi-compiler.test.mjs`

**Interfaces:**
- Consumes: `Context.stats: UnionStats | null`, `getPaths(stats)`, and the existing `getFileServices(context, stats)`.
- Preserves: the initial `getFileServicesAsync(context)` behavior and Koa middleware signature.

- [ ] Add an integration test named `MultiCompiler refreshes hash-based public paths after recompilation`.
  - Configure a Web child with a public path containing `[fullhash]`.
  - Wait for its initial compilation and verify the asset is served under the initial resolved prefix.
  - Change an input asset so the next compilation has a different hash; trigger watch recompilation using the existing test harness.
  - Wait for the next compilation completion without a fixed sleep.
  - Verify the asset is served under the new resolved prefix.
- [ ] Run `pnpm test:multi-compiler` and confirm the new-prefix assertion fails with the current one-time service initialization.
- [ ] Track the effective ordered `[outputPath, publicPath]` list used to create the current services.
- [ ] When a different non-null Stats object becomes current, calculate its effective paths. Recreate services only when those paths differ; update the tracked Stats reference even when paths are unchanged.
- [ ] Keep the previous services and paths while Stats is null.
- [ ] Add or adapt a focused test/helper only if needed to verify unchanged effective paths do not cause unnecessary service reconstruction; do not expose internals solely for testing.
- [ ] Run `pnpm test:multi-compiler` and confirm all focused tests pass.
- [ ] Run `pnpm lint`.
- [ ] Commit as `fix: refresh changed compilation routes`.

## Final Verification

- [ ] Run `pnpm test:multi-compiler`.
- [ ] Run `pnpm test`.
- [ ] Run `pnpm lint`.
- [ ] Inspect the diff and confirm only the planned middleware and test changes were made.
- [ ] Perform an over-engineering review; remove any added code that is not required by the acceptance criteria.
