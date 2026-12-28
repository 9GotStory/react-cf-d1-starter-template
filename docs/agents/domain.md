# Domain Docs

How engineering skills consume this repository's domain documentation when exploring the codebase. This `Base Template` defaults to a **single-context** layout using root `GLOSSARY.md` and root `docs/adr/`.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or **`GLOSSARY-MAP.md`** at the repo root if a downstream `Connected Project` has expanded to multiple contexts (read each context's `GLOSSARY.md` relevant to the topic).
- **`docs/adr/`**: read ADRs that touch the area you are about to work in. In multi-context repositories, also check `src/<context>/docs/adr/` for context-scoped decisions.

If any of these files don't exist yet, **proceed silently**. Do not flag their absence or suggest creating them upfront. The `/domain-modeling` skill creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo (default for this `Base Template` and most `Connected Project` repos):

```text
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-single-worker-static-assets.md
│   ├── 0002-raw-sql-wrangler-migrations.md
│   ├── 0003-global-first-multi-agent-and-frontend-design-baseline.md
│   ├── 0004-cloudflare-config-and-cf-cli.md
│   └── 0005-feature-modules.md
└── src/
```

Multi-context expansion (for a downstream `Connected Project` that genuinely grows multiple bounded contexts, signaled by `GLOSSARY-MAP.md` at the root):

```text
/
├── GLOSSARY-MAP.md
├── docs/adr/                          <- system-wide decisions
└── src/
    ├── <context-a>/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  <- context-specific decisions
    └── <context-b>/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, refactor proposal, hypothesis, or test name), use the exact term defined in `GLOSSARY.md` (for example: `Base Template`, `Connected Project`, `Verification Gate`, `Deployment Preflight`) and avoid synonyms listed under `_Avoid_`.

If the concept you need is not in the glossary yet, either you are inventing language the project does not use (reconsider) or there is a real domain gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your proposal or output contradicts an existing ADR, surface the conflict explicitly rather than silently overriding it:

> _Contradicts ADR-0002 (raw SQL & Wrangler migrations), but worth reopening because..._
