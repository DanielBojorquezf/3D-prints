# 0006. Lab: contratos con el worker, borradores e IA

Fecha: 2026-11-17

## Contexto

La spec (§8) define qué hace el Lab, pero no el formato exacto de los payloads entre la web y el worker, cómo se refieren los filamentos en un manifiesto ni cómo convive el asistente con los borradores. Tampoco hay un `source_type` para OBJ.

## Decisión

- **OBJ se guarda como `mesh_stl`.** El enum no tiene `obj` y el worker convierte OBJ y STL igual (trimesh). Si algún día se necesita distinguirlos, se agrega el valor en una migración nueva.
- **Filamentos en el manifiesto por «material-color»** (`pla-rojo`, `petg-gris-oscuro`) o por uuid. Los uuid de `filaments` cambian entre bases; el slug no. La web los resuelve con `resolveFilament`.
- **Payloads de jobs** (los valida el worker con pydantic):
  - `analyze_mesh`: `{ model_version_id, source_path, source_format }`.
  - `generate_parametric`: `{ model_version_id, generator, params }`.
  - `filament_map` siempre va con la forma del worker: `{ [parte]: { filament_id, slot? } }` (`workerFilamentMapSchema`, `toWorkerFilamentMap`).
  - `apply_edit`: `applyEditPayloadSchema` de `packages/shared` → `{ draft_id, model_version_id, params, filament_map, operations }`.
  - `slice`: `{ model_version_id, draft_id | null, profile_id, filament_map, params, params_hash, cache_key }`. El worker calcula su propia llave de caché y devuelve `{ slice_result_id, cached }` en `jobs.result`; quien espera un rebanado lee ese id. El `cache_key` de la web solo sirve para no duplicar jobs en curso y para responder al instante si ya hay un resultado guardado con esa llave.
- **Las partes del GLB/3MF se llaman como `parts[].id`** del manifiesto, en mm y con Z arriba. El visor gira −90° en X.
- **Aceptar un borrador crea la versión v+1** con el manifiesto base, cuyos valores por defecto pasan a ser los del borrador (parámetros y `default_filament`). Las rutas de salida se copian del borrador.
- **El asistente prepara operaciones y las aplica en lote.** Cada herramienta valida con `validateOperations` y deja la operación pendiente; `render_preview` (o el fin del turno) crea un solo borrador + `apply_edit` y espera el render hasta 90 s para que la IA lo revise. La IA nunca llama a «Aceptar».
- **Gasto de IA** se suma desde `lab_messages.cost_usd` del mes en curso (hora de Ciudad de México). El generador de descripciones de producto no tiene hilo y todavía no registra su costo.
- **`pnpm ai:evals` corre con Vitest** (`vitest.evals.config.ts`) en lugar de agregar `tsx`. Omite los proveedores sin llave. `AI_EVALS_PROVIDERS=xai,openai` limita los proveedores y `AI_EVALS_SETTINGS` acepta un JSON de `settings.ai` para probar otros modelos.

## Consecuencias

El worker y la web comparten los esquemas de `packages/shared`; si cambia un payload, cambia ahí primero. Un rol `lab` puede guardar versiones pero no crear variantes (RLS de catálogo): la UI se lo dice en vez de fallar en silencio.
