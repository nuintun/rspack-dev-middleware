# MultiCompiler Web Development Middleware Design

## Intent

Allow `rspack([nodeConfig, webConfig])` to use one dev-middleware instance while preserving each compiler's platform-specific behavior. Node compilers continue to participate in the shared MultiCompiler watch cycle and emit normal build output; Web compilers additionally receive the dev middleware output filesystem, HTTP asset serving, HMR hooks, HMR plugins, and injected client.

## Goals

- Keep one `MultiCompiler.watch()` lifecycle for all child compilers.
- Use `compiler.platform.web` to identify Web compilers.
- Apply dev-only behavior only to Web child compilers.
- Keep Node compiler output on its configured output filesystem.
- Build dev file services only from Web child compilation stats.
- Preserve the existing behavior for a single Web compiler and for a MultiCompiler containing only Web compilers.

## Non-goals

- Do not disable Node watch.
- Do not create independent watchers for Node and Web.
- Do not add public options or dependencies.
- Do not change the public middleware/Expose API.
- Do not change production compilation behavior.
- Do not filter public aggregate compilation callbacks or logging stats.

## Approaches

1. **Filter child compilers for every dev operation.** Rejected: this would split or reconstruct the MultiCompiler and complicate the unified watch lifecycle.
2. **Keep MultiCompiler watch; scope dev/HMR behavior to Web children.** Selected: it preserves Rspack's shared watcher and limits the change to the existing compiler iteration points.
3. **Keep the current all-child dev setup and filter only HMR.** Rejected: Node output would still be redirected to memfs and exposed as HTTP assets.

## Design

- Determine Web child compilers with `compiler.platform.web`.
- Keep `setupWatching` operating on the original compiler/MultiCompiler unchanged.
- Set the middleware output filesystem only on Web compilers.
- Register write-to-disk hooks only on Web compilers; Node's native output path remains untouched.
- Validate `output.publicPath` only for Web compilers because only they are served by this middleware.
- Keep `setupHooks` on the original compiler. MultiCompiler's aggregate `done` hook continues to supply complete MultiStats to `onCompilationDone`, logging, and existing callbacks; do not change their public semantics.
- Inject HMR output names, hooks, HMR plugin, and client only into Web compilers.
- Filter child compilation stats by `compilation.compiler.platform.web` only when deriving HTTP file-service paths. Node output must not be exposed through the Web middleware.
- If there are no Web compilers, do not inject HMR client/plugins into Node compilers. Preserve the existing shared watch lifecycle and public middleware API.

## Constraints

- Existing TypeScript, Rspack, Koa, and test conventions only.
- No `any`, no non-null assertions, no new dependencies.
- Preserve existing comments and formatting except where the behavior requires a change.
- Keep single-compiler behavior unchanged.
- A mixed MultiCompiler must watch both children, serve only Web output from middleware memory FS, and write Node output through its configured filesystem.

## Acceptance

A regression test with one Node compiler and one Web compiler proves that both are watched, Node output is not redirected to middleware memfs or served over HTTP, only Web receives HMR/client injection, and aggregate callbacks still receive the original MultiStats. Existing test/build/type-check commands must also pass.
