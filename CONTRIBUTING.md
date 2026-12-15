# Contributing

## Before making changes

- Read the requirements, architecture, database, and security documents.
- Keep changes focused and reviewable.
- Do not add real company or employee data.
- Never commit `.env` files, API keys, service-role keys, tokens, or private documents.

## Branch and commit conventions

Use short feature branches, for example:

- `feat/auth-foundation`
- `feat/allocation-workflow`
- `fix/worker-rls-policy`
- `docs/database-decisions`

Prefer conventional commit messages:

- `feat: add worker allocation list`
- `fix: enforce worker task ownership`
- `docs: clarify submission workflow`
- `test: cover worker isolation policies`

## Quality expectations

- Validate user input on the server.
- Add tests for business logic and authorization.
- Include database migration and RLS tests when changing tenant-owned data.
- Do not rely on UI-only permission checks.
- Update documentation when behavior or architecture changes.
- Run formatting, linting, type checks, and relevant tests before merging.

## Pull requests

Describe:
1. What changed and why.
2. Which roles and workflows are affected.
3. Any schema or environment changes.
4. Security implications and authorization tests.
5. Screenshots for meaningful UI changes, using synthetic data only.
