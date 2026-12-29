# AGENTS.md

Guide for AI coding agents (Claude Code, Codex, Antigravity, Cursor…) working in this repo. Humans: the same rules apply to you; start at [docs/README.md](docs/README.md).

vCraft is a digital showcase and marketplace for the Phú Vinh rattan and bamboo craft village (course project INT3306). Docs and UI copy are in Vietnamese; code, identifiers and code comments are in English.

## Rule 1: docs are the source of truth

`docs/` is the baseline. Code must match it; when they disagree, the docs are correct until a PR changes them.

- Read the relevant BRD, SRS and design docs **before** writing code. Do not invent behaviour, fields, endpoints or error codes that the docs do not define.
- If your change makes any doc wrong, **update that doc in the same change**. Never leave docs behind.
- If the docs look wrong or are missing something, say so and propose the doc change; do not silently code around them.

| You change | Update |
|---|---|
| `backend/prisma/schema.prisma`, migrations | [data-dictionary.md](docs/design/data-dictionary.md), [erd.md](docs/design/erd.md) |
| API path, request or response | [api.md](docs/design/api.md), `docs/srs/<group>/01-architecture.md` |
| Error codes | [error-codes.md](docs/design/error-codes.md) |
| Use-case flow or business rule | `docs/brd/<group>/usecase.md` + its `CHANGELOG.md` (bump `version`) |
| Colours, tokens, shared components | [design-system.md](docs/design/design-system.md) |
| Architecture, libraries, infrastructure | [architecture.md](docs/design/architecture.md) |
| Commands, env vars, ports, seed accounts | [setup.md](docs/setup.md), `.env.example` |
| Coding conventions (decorators, outbox, schedulers…) | [conventions.md](docs/conventions.md) |
| Ownership or order of work | [plan.md](docs/plan.md) |
| CI or PR process | [ci-cd.md](docs/design/ci-cd.md) |

## Rule 2: shared files

`schema.prisma`, `backend/src/app.module.ts`, `package.json` files and the frontend layout shells are shared by the whole team. Anyone may edit them, but tell the user that the change touches a shared file so they can inform the team, and keep the change small and explained.

## Rule 3: writing docs

- Structure: Summary/Overview first, then tables, then steps. Tables over paragraphs; one short idea per cell.
- Standard labels for headings and table columns: Summary, Overview, PIC, Step, Action, Check, DoD (Definition of Done), Mode (Waterfall / Agile), Dependencies, Rules, Troubleshooting.
- No conversational or narrative labels (e.g. "Thấy gì là xong", "X mở đường", "Làm gì"); use the standard term instead.
- Link to the source section (BRD/SRS anchor) instead of repeating its content. Content may be Vietnamese; labels stay standard.
- Exception: the root `README.md` follows product-repo style (tagline, link row, Features bullets, one Quick start code block, System design diagram, ~60 lines). Keep detail in `docs/`.

## Where things are

| Need | Look in |
|---|---|
| Who owns which use case, Jira ticket | [docs/plan.md](docs/plan.md) |
| What a use case must do (`UC-nn`, `BR-n`, `ERR-UCnn-nn`, acceptance criteria) | `docs/brd/<NN>-<group>/usecase.md` |
| How it is built, test cases | `docs/srs/<NN>-<group>/` and [docs/srs/README.md](docs/srs/README.md) (cross-group contracts) |
| Endpoints (`/api/v1`) | [docs/design/api.md](docs/design/api.md) — wins over older paths in `srs/*/01-architecture.md` |
| Local setup, seed accounts | [docs/setup.md](docs/setup.md) |
| Google Cloud deploy | [docs/deploy.md](docs/deploy.md) |
| Coding conventions | [docs/conventions.md](docs/conventions.md) |

Codes link across layers: use case → `BR` / `ERR` → acceptance criteria → test case. When changing a rule, follow the code to every place that uses it.

## Stack and commands

- `backend/`: NestJS + Prisma + PostgreSQL, port 3001, prefix `/api/v1`. One module per BRD group under `backend/src/modules/`.
- `frontend/`: Next.js App Router, port 3000. The browser calls same-origin `/api/v1`; Next.js proxies to the backend.
- Infra: Docker Compose (Postgres + MinIO).

```sh
npm run setup          # first time
npm run infra:up       # start Postgres + MinIO
npm run dev            # backend + frontend together
npm run lint           # backend + frontend
npm run typecheck      # backend + frontend
npm test               # backend + frontend unit tests
npm run db:migrate -- --name <change>   # after editing schema.prisma
```

## Conventions

- Business errors: `BusinessException` with a code from `error-codes.md`. Notifications: `OutboxService.emit()` inside the same transaction. Payments: inject `PAYMENT_GATEWAY`. Details in [conventions.md](docs/conventions.md).
- Never edit a migration that is already on `main`.
- UI uses the tokens in `frontend/src/styles/foundation.css` and components in `frontend/src/components/arc/`, following [design-system.md](docs/design/design-system.md).
- Storefront copy says "mã QR", never "tem QR".
- Branch `<type>/<short-desc>`, PR title `<type>: <description>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`). Squash merge uses the PR title as the commit message. Do not commit or push unless asked.
