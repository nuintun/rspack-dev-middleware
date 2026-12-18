# MultiCompiler Public Path Routing Design

## Intent

Make HTTP asset routing deterministic when multiple Web compilers contribute output to one dev middleware. Multiple Web compilers may share a `publicPath` when their emitted URL paths do not conflict. More-specific public paths must take precedence over broader prefixes, and file services must follow the latest completed compilation.

## Goals

- Allow multiple Web compiler services to use the same `publicPath`.
- Serve non-conflicting files from all services sharing a `publicPath`.
- Match longer, more-specific `publicPath` prefixes before shorter prefixes.
- Rebuild file services when a new non-null Stats object becomes current.
- Preserve the existing behavior of a single Web compiler and the existing `Service.respond()` file lookup.

## Non-goals

- Do not reject duplicate `publicPath` values.
- Do not scan output directories or build a URL-to-file registry to detect collisions.
- Do not implement per-asset or per-chunk `publicPath` routing.
- Do not change function-valued `publicPath` support; Web compiler functions remain rejected by `assertPublicPath()`.
- Do not change `auto`, relative-path, empty-path, or trailing-slash semantics.
- Do not change the public middleware API, add options, or add dependencies.

## Approaches

1. **Keep one Service per Web compilation; sort by prefix specificity and refresh on Stats changes.** Selected. It reuses the existing sequential lookup: `Service.respond()` returns false when a file is absent, allowing the next service to try. A stable sort preserves compiler order for equal prefixes.
2. **Reject duplicate public paths or merge services sharing a prefix.** Rejected. Duplicate prefixes are valid when compilers emit different URL paths, and merging would add an unnecessary abstraction over the existing service list.
3. **Build a URL registry and detect duplicate emitted URLs.** Rejected. It requires scanning or maintaining asset state across compilations and adds complexity not needed for request-time lookup.

## Design

- Continue creating one `Service` for each Web compilation in the current Stats.
- Sort the resulting `FileService[]` by `publicPath.length` descending. JavaScript's stable sort preserves the original compiler order when prefixes have equal length.
- Do not special-case equal `publicPath` values. The existing request loop tries each matching service; a service whose file is absent returns false, so another service with the same prefix can serve its own file.
- When two services contain the same relative path under the same effective URL, the URL is ambiguous. Do not add collision detection; the first matching service in stable order wins. Configurations should avoid such collisions.
- Keep the last services while `context.stats` is null during invalidation. When `context.stats` becomes a different non-null Stats object, rebuild services from that Stats before serving the request.
- Keep `assertPublicPath()` and its existing Web-only rejection of function-valued `publicPath`.
- Leave `Service.respond()`, `getPaths()`, public-path normalization, and all public interfaces unchanged.

## Constraints

- TypeScript and the existing Node.js test runner only.
- No new dependencies, public options, or public API changes.
- Preserve project formatting, comments, and existing behavior outside the routing fixes.
- Keep the implementation limited to `src/server/dev/middleware.ts` unless tests reveal a necessary change elsewhere.

## Acceptance

- Two Web compilers with the same `publicPath` and different output files can both serve their files.
- A longer matching `publicPath` is tried before a shorter overlapping prefix.
- After a new compilation changes a Web compiler's output path or public path, requests use the new service configuration.
- During invalidation, the last valid services are retained until new Stats are available.
- Existing function-valued Web `publicPath` rejection and the existing MultiCompiler tests remain unchanged.
- `pnpm test:multi-compiler` and `pnpm lint` pass.
