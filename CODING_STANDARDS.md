# Coding Standards

Concise engineering standards enforced across this repository (used by contributors and `/code-review`).

## TypeScript & Runtime Boundaries

- **Strict TypeScript everywhere**: `strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax: true`.
- **No `any`**: prefer explicit types, `unknown` with Zod parsing, or inferred Hono RPC / D1 row types.
- **Respect runtime boundaries** (enforced by ESLint + split `tsconfig.*.json`):
  - `src/client/**` — browser/React only; may import `type { AppType }` from `src/worker/app.ts` only inside `src/client/lib/api.ts`.
  - `src/worker/**` — Cloudflare Worker runtime only; never import React or browser DOM modules.
  - `src/shared/**` — runtime-agnostic Zod schemas and domain types only; never import `react`, `hono`, `client`, or `worker`.
- **Generated Worker types**: `.cloudflare/types/` is generated and ignored; run `pnpm cf-typegen` after changing `cloudflare.config.ts`.

## Modules

- **One Module per domain**: put every feature in `src/worker/modules/<name>/`, `src/client/modules/<name>/` and `src/shared/schemas/<name>.ts`, following [docs/modules.md](./docs/modules.md). `items` is the reference.
- **Import another Module only through its `index.ts`** (enforced by ESLint). Shared code in `lib/` and `components/` never imports a Module.
- **Thin routes**: a route validates, calls the repository or service, and responds. It holds no SQL or business rules.
- **One owner per table**: only the owning Module's `repository.ts` queries it.

## Worker API & Error Contract

- **Validate at the boundary**: validate all incoming payloads with Zod (`@hono/zod-validator`) using schemas in `src/shared/schemas/`.
- **No floating promises** (enforced by ESLint): await or return every promise, or pass it to `c.executionCtx.waitUntil()`; the runtime can cancel anything else once the response is sent.
- **No request state in module scope**: one Worker instance serves many requests, so keep per-request data in the Hono context.
- **Uniform JSON error envelope**: every `/api/*` error (400, 404, 413, 500, 503) must return `{ error: { code: string, message: string, details?: unknown } }`.
- **Keep `/api/*` isolated from SPA fallback**: never remove `runWorkerFirst: ['/api/*']` in `cloudflare.config.ts`.
- **Security baseline**: keep `secureHeaders()` and `bodyLimit()` enabled on `/api/*`, keep `public/_headers`, including its Content-Security-Policy, for static assets (Cloudflare does not apply it to Worker responses), and never leak stack traces or internal SQL details in responses.

## Cloudflare D1 & Migrations

- **Parameterized Raw SQL only**: bind all dynamic values with `.bind(...)`; ESLint rejects interpolated SQL and SQL outside `repository.ts`. For a list of values, use `IN (SELECT value FROM json_each(?1))`.
- **Bounded, indexed queries**: give every list query a `LIMIT`, and index the columns it filters or sorts by.
- **Atomic writes**: send dependent writes in one `db.batch([...])`, which D1 commits or rolls back together. Check a condition inside the write (`UPDATE ... WHERE ... RETURNING`), not in a query before it.
- **No ORM without an ADR**: do not add an ORM unless an accepted ADR supersedes `docs/adr/0002-raw-sql-wrangler-migrations.md`.
- **Expand-and-contract migrations**: keep `migrations/*.sql` additive and backward-compatible across deployments; never edit an already-applied migration.

## React Client, TanStack Query & shadcn/ui

- **Zero-codegen boundaries**: keep React Router in Library mode and API calls on Hono RPC (`hc<AppType>`).
- **Server state in TanStack Query**: define reusable `queryOptions` and mutation hooks in `src/client/modules/<name>/queries.ts`.
- **Validate API responses**: parse every success response with a schema from `src/shared/schemas/` via `parseApiResponse` (`src/client/lib/api.ts`) before a query or mutation returns it; Hono RPC types describe what the Worker should send, not what arrived. Cover each response schema in the Module's Worker tests against real Worker output so the client never rejects a valid response.
- **UI primitives**: place shadcn/ui primitives under `src/client/components/ui/` and add new ones via `pnpm dlx shadcn@latest add ...`.
- **Project design system**: honor a committed project-level `DESIGN.md` (Open `DESIGN.md` Spec) when present; never invent or silently overwrite established design tokens, and keep `.impeccable/` runtime artifacts ignored.
- **Accessible forms**: provide labels (`<label>` or `aria-label`), `role="alert"` for errors, and disable submit buttons while mutations are pending.

## Testing, Security & Git Hygiene

- **Offline-first Verification Gate**: `pnpm verify` must pass 100% offline with zero Cloudflare credentials or `.dev.vars`.
- **Test Worker + D1 with real SQLite**: write API integration tests next to each Module's routes using `@cloudflare/vitest-plugin` (migrations auto-apply in-memory).
- **Never commit secrets**: keep `.dev.vars` gitignored; Gitleaks must pass cleanly.
- **Git conventions**: Trunk-based short-lived branches, Conventional Commits, squash merge into `main`.
