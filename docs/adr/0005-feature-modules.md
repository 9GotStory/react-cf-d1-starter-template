# Feature Modules inside Each Runtime

Status: accepted

Downstream projects grow by adding features, and one shared `app.ts` with shared folders per file type makes every feature touch the same files. We organize code as `Modules`: one domain with the same name in `src/shared/schemas/`, `src/worker/modules/` and `src/client/modules/`. ESLint enforces the borders, so the `Verification Gate` rejects a violation from a person or an agent alike.

## Considered Options

- **A folder per Module inside each runtime (Selected):** Keeps the client, Worker and shared boundaries, their separate `tsconfig` files and their lint rules, with no new dependency.
- **One folder per Module with `client/`, `worker/` and `shared/` inside:** Puts a whole feature in one place, but mixes runtimes under one tree and makes an import from the wrong runtime easier to miss.
- **Folders per file type (`routes/`, `repositories/`, `features/`):** The previous layout. Fine for one feature, but nothing shows which files belong together or stops features from depending on each other's internals.
- **Packages in a monorepo:** The strongest borders, but adds the workspace overhead that ADR-0001 rejected.

## Consequences

- A feature touches three folders. The shared name connects them.
- Modules share one Worker and one D1 database. The borders are in the code, not in deployment.
- Lint sees imports, not SQL text, so review must check that a `Module` queries only its own tables.
- The promise rule needs type information, which makes `pnpm lint` a few seconds slower.
