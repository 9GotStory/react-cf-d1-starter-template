# Building with Modules

How to add a feature to a `Connected Project`. Every feature is a `Module`: one domain, such as `customers`, with the same name in each runtime. The reasons are in [ADR-0005](./adr/0005-feature-modules.md).

## Layout

`items` is the reference `Module`. Copy its shape:

```text
src/shared/schemas/items.ts          # Zod schemas and types for requests and responses
src/worker/modules/items/
├── routes.ts                        # HTTP only: validate, call, respond
├── repository.ts                    # The only file with SQL
└── items.test.ts                    # API tests against a real in-memory D1
src/client/modules/items/
├── queries.ts                       # Query options and mutation hooks
├── items-page.tsx                   # Page and its private components
└── items-page.test.tsx
```

Add these files only when they are needed:

| File         | Add it when                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `service.ts` | A business rule needs more than one repository call, or is worth testing without HTTP             |
| `index.ts`   | Another `Module` needs something from this one. Export only that, and nothing else becomes public |

Code that belongs to no domain goes in `src/worker/lib/`, `src/client/lib/` or `src/client/components/`.

## Rules

| Rule                                                                             | Checked by |
| -------------------------------------------------------------------------------- | ---------- |
| A `Module` imports another only through its `index.ts`, as in `../customers`     | ESLint     |
| `lib/` and `components/` never import a `Module`                                 | ESLint     |
| SQL lives only in a `repository.ts`, with `?1` placeholders and no built strings | ESLint     |
| Every promise is awaited, returned, or passed to `c.executionCtx.waitUntil()`    | ESLint     |
| A table belongs to one `Module`; others ask that `Module` for its data           | Review     |
| Routes hold no business rules or SQL                                             | Review     |
| Two `Modules` never import each other; move the shared part into a third         | Review     |

Do not turn a rule off to make a change pass. If a rule blocks a sound design, change the rule in its own pull request.

## Add a Module

For a `Module` named `customers`:

1. **Migration**: create the next numbered file in `migrations/`, with an index for each column that lists filter or sort by.
2. **Schemas**: create `src/shared/schemas/customers.ts` for the request and response bodies.
3. **Repository**: create `src/worker/modules/customers/repository.ts`. Map rows to the shared types, and limit every list query.
4. **Routes**: create `src/worker/modules/customers/routes.ts`. Chain the handlers and validate input with `zValidator('json', schema, rejectInvalid)`.
5. **Mount** the routes in `src/worker/app.ts` with `.route('/customers', customersRoutes)`, inside the existing chain.
6. **Client**: create `queries.ts` and the page in `src/client/modules/customers/`, then add the route and its navigation link in `src/client/App.tsx`.
7. **Tests**: cover the success, invalid input and response schema cases in the Worker, and the loading error and main action on the page.
8. Run `pnpm verify`.

To remove a `Module`, delete its files, its lines in `app.ts` and `App.tsx`, and drop its table in a later release.
