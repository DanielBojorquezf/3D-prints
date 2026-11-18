# Manifest fixtures

Shared examples for the model manifest (`spec.md` §8.3). Both validators must agree on every file:

- Zod (source of truth): `packages/shared/src/manifest.ts`
- pydantic mirror: `services/worker/src/printworker/manifest.py`, tested by `services/worker/tests/test_manifest_fixtures.py`

`valid/*.json` must parse. `invalid/*.json` must be rejected; the file name says why. Each file is a bare manifest with no wrapper, and each invalid file should break exactly one rule.

When you change a rule in `manifest.ts`, mirror it in `manifest.py` and add a fixture here. Then run both suites: `pnpm --filter @impresiones/shared test` and `cd services/worker && uv run pytest tests/test_manifest_fixtures.py`.
