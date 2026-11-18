# Worker

Python 3.12 process that claims jobs from the `jobs` table (`claim_job`, `FOR UPDATE SKIP LOCKED`), runs them and writes results to Postgres and Storage. Job types: `analyze_mesh`, `generate_parametric`, `apply_edit`, `slice`, `render`, `image_to_3d`, `order_finalize` (one module each in `src/printworker/jobs/`).

## Commands

```bash
uv sync
uv run pytest
uv run ruff check && uv run ruff format --check src tests
uv run worker run                      # needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
uv run worker profiles --tag 2.5.1     # refreshes profiles/ from the OrcaSlicer repo
```

On Windows behind a corporate proxy, set `UV_SYSTEM_CERTS=1` before `uv sync`.

## Docker (OrcaSlicer + xvfb)

The image extracts the OrcaSlicer 2.5.1 AppImage to `/opt/orca` and runs it with `xvfb-run`. From the repo root:

```bash
docker compose --env-file apps/web/.env.local build worker
docker compose --env-file apps/web/.env.local up -d worker
docker compose logs -f worker
```

`printlab` is a separate git repository. Without it the worker uses its built-in generators. To install it:

```bash
docker compose build --build-arg PRINTLAB_GIT_URL=git+https://github.com/ORG/printlab.git worker
```

## Environment

| Variable | Use |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database and Storage (server only) |
| `WORKER_ID`, `WORKER_POLL_SECONDS`, `WORKER_REALTIME` | Worker identity, polling interval, Realtime wake-up |
| `ORCA_BIN` | Slicer path; without it `slice` falls back to an estimate (±20 %) and says so in `warnings` |
| `MESHY_API_KEY`, `TRIPO_API_KEY`, `IMAGE_TO_3D_PROVIDER` | `image_to_3d`; without a key the job fails non-retryably with a message in Spanish |

## Slicing notes

- All parts go into a single 3MF object with components and one extruder per part in `Metadata/model_settings.config`. Separate objects get moved apart by Orca's arrange step, or rejected as G-code conflicts with `--arrange 0`.
- Grams by slot come from `Metadata/slice_info.config`. Purge is measured from the G-code (flush lengths in `M620.10 ... L` plus prime tower extrusion); if that is missing, it falls back to the flush matrix.
- `slice_results.cache_key` uses the same function as `apps/web/lib/lab/hash.ts` (`tests/test_slicing.py` pins both values).
- Profiles and their provenance live in `profiles/` (`provenance.json`). Calibration against Bambu Studio: `docs/calibracion.md`.
