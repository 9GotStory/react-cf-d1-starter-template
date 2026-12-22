# Defer the Migration to `cloudflare.config.ts` and the `cf` CLI

Status: proposed

`@cloudflare/vite-plugin` v2 no longer reads `wrangler.jsonc`: it requires `cloudflare.config.ts` and deploys through the `cf` CLI. We stay on v1 with Wrangler for now and migrate later as one planned change. A trial showed that the migration works and stays offline, but v2 reached its first stable release on 8 December 2026 and shipped nine releases in its first two weeks, while v1 still receives patches (1.72.3 on 17 December 2026).

## Considered Options

- **Stay on v1, migrate on a trigger (Selected):** Keeps the current deploy path, which was only just fixed, and spares new Connected Projects from early v2 changes. The cost is that projects created before the migration must migrate themselves later.
- **Migrate now:** New projects start on Cloudflare's recommended toolchain and gain typed configuration, a deploy that refuses a mismatched environment, and no committed 17,000-line `worker-configuration.d.ts`. The cost is adopting a two-week-old major version in every new project.
- **Stay on v1 indefinitely:** No work today, but the template would drift away from the toolchain Cloudflare now recommends for new projects.

## Migration Triggers

Start the migration when any of these happens, and review this decision by 31 March 2027 at the latest:

- v1 stops receiving patches, or Cloudflare announces its end of support.
- A security fix or a feature we need ships only in v2.
- v2 goes a full month without a breaking change or a regression that affects this template.

## Trial Evidence

Tested on 22 December 2026 against `main` at `d4b9e0e`, with `cf` 1.2 and plugin 2.2, in a throwaway copy. No Cloudflare account was used and nothing was deployed.

- With network access removed, type generation, Worker type checking, Worker + D1 tests, the build, and local D1 migrations and seeding all passed.
- `cf migrate` converted the bindings but left manual work: the D1 migrations directory and the `production` environment name.
- `CLOUDFLARE_ENV` is ignored. `CLOUDFLARE_ENV=staging vite build` succeeded but produced the local configuration.
- The build records its mode, and `cf deploy --prebuilt --dry-run --mode prod` rejected a staging build.

## Consequences

Until the migration, `@cloudflare/vite-plugin` must stay on v1, so its major-version Dependabot PRs (currently #15) must not be merged.

The migration must be one change that covers these points:

- **Environment selection:** replace `CLOUDFLARE_ENV` and `--env` with `--mode` in both deploy workflows.
- **Production mode name:** use `prod`, not `production`. Vite builds use `production` by default, so a plain `pnpm build` would otherwise select the real production configuration.
- **Unknown modes:** map `development`, `production`, `test` and an undefined mode to the local configuration, and throw on anything else. With a catch-all fallback, a mistyped mode silently builds the local configuration.
- **Local D1 ID:** replace the all-zero ID, which `cf d1` rejects, with a valid-format dummy such as `00000000-0000-4000-8000-000000000000`, and update Deployment Preflight to reject the new value.
- **D1 commands:** `cf d1 migrations apply` accepts only a database ID, not a name or binding, so scripts and workflows must supply the ID for each environment.
- **Type generation:** types move to the ignored `.cloudflare/types/`, so `pnpm verify` must run `cf workers types` before type checking or it fails on a fresh clone.
- **Deployment Preflight:** it parses `wrangler.jsonc`, so it needs a new source, such as the JSON files in the build output.
- **Documentation:** update ADR-0001, ADR-0002, `AGENTS.md`, `CODING_STANDARDS.md`, `README.md` and `docs/deployment.md`, which all refer to Wrangler or `wrangler.jsonc`.
