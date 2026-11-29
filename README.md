# React + Cloudflare Workers + D1 Starter Template

A lean, offline-first, multi-agent-ready starter template for full-stack TypeScript applications on Cloudflare Workers + D1 (Free Tier).

## Stack

- **Frontend**: React 19 (Vite 8) + Strict TypeScript + Tailwind CSS v4 + shadcn/ui + React Router v8 (Library mode) + TanStack Query
- **Backend**: Cloudflare Workers Static Assets (`@cloudflare/vite-plugin`) + Hono + Hono RPC (`hc<AppType>`) + Zod
- **Database**: Cloudflare D1 (SQLite) with parameterized Raw SQL repositories and native Wrangler migrations (`migrations/*.sql`)
- **Quality & Testing**: pnpm, ESLint (Flat Config), Prettier, Vitest 5, React Testing Library, `@cloudflare/vitest-plugin`

## Quickstart (Offline Base Template)

```bash
pnpm install
pnpm cf-typegen
pnpm db:migrate:local
pnpm db:seed:local
pnpm verify
pnpm dev
```

No Cloudflare account, API tokens, or `.dev.vars` are required to develop or pass `pnpm verify`.

## Common Commands

| Command                     | Purpose                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Run Vite + local Cloudflare Worker & D1 (`PORT=5174 pnpm dev` for parallel worktrees) |
| `pnpm verify`               | Offline Verification Gate (`typecheck`, `lint`, `format:check`, `test`, `build`)      |
| `pnpm test:client`          | Run client & shared unit/component tests (Vitest + RTL)                               |
| `pnpm test:worker`          | Run Worker + in-memory D1 integration tests (`@cloudflare/vitest-plugin`)             |
| `pnpm db:migrate:local`     | Apply `migrations/*.sql` to local `.wrangler/state` D1                                |
| `pnpm db:seed:local`        | Seed minimal starter rows into local D1                                               |
| `pnpm db:reset:local`       | Wipe local D1 state and re-apply migrations                                           |
| `pnpm cf-typegen`           | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc`                          |
| `pnpm preflight:staging`    | Run Deployment Preflight for Staging                                                  |
| `pnpm preflight:production` | Run Deployment Preflight for Production                                               |

## Documentation

- [GLOSSARY.md](./GLOSSARY.md) — Canonical domain terms (`Base Template`, `Connected Project`, `Verification Gate`, `Deployment Preflight`)
- [AGENTS.md](./AGENTS.md) — Multi-agent conventions and Verification Gate rules
- [docs/deployment.md](./docs/deployment.md) — Promoting to a Connected Project (Staging & Production)
- [docs/adr/](./docs/adr/) — Architecture Decision Records
