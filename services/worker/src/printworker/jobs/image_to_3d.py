"""image_to_3d: photo -> mesh through Meshy or Tripo, then a new model (ai_generated, own) + analyze_mesh.

Providers (official docs checked 2026-11-17):
- Meshy: POST https://api.meshy.ai/openapi/v1/image-to-3d {image_url: data URI, target_formats: ["stl"]}
  -> {result: task_id}; GET .../image-to-3d/{id} -> status PENDING|IN_PROGRESS|SUCCEEDED|FAILED|CANCELED,
  model_urls.stl, task_error.message.
- Tripo: POST https://openapi.tripo3d.ai/v3/files (multipart) -> data.file_token;
  POST /v3/generation/image-to-model {input: file_token, model, texture: false, pbr: false} -> data.task_id;
  GET /v3/tasks/{id} -> data.status queued|running|success|failed|cancelled, data.output.model_url (GLB,
  expires in 5 minutes).
Keys come from the worker environment (MESHY_API_KEY, TRIPO_API_KEY); without one the job fails
without retrying.
"""

from __future__ import annotations

import base64
import io
import os
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

import httpx
import numpy as np
import trimesh

from ..config import ssl_context
from ..loop import JobContext, JobFailure
from .common import require, slugify

POLL_SECONDS = 3.0
MESHY_URL = "https://api.meshy.ai/openapi/v1/image-to-3d"
TRIPO_URL = "https://openapi.tripo3d.ai/v3"


class ProviderError(RuntimeError):
    def __init__(self, message: str, *, retryable: bool) -> None:
        super().__init__(message)
        self.retryable = retryable


def _http_error(provider: str, resp: httpx.Response) -> ProviderError:
    detail = resp.text[:300]
    if resp.status_code in (401, 403):
        return ProviderError(
            f"{provider} rechazó la llave de API ({resp.status_code}). Revisa la variable en el worker.",
            retryable=False,
        )
    if resp.status_code == 402:
        return ProviderError(
            f"{provider} no tiene créditos suficientes. Recarga la cuenta y reintenta.",
            retryable=False,
        )
    if resp.status_code == 400:
        return ProviderError(f"{provider} no aceptó la imagen: {detail}", retryable=False)
    return ProviderError(
        f"{provider} respondió {resp.status_code}: {detail}",
        retryable=resp.status_code in (408, 429) or resp.status_code >= 500,
    )


@dataclass
class Generated:
    data: bytes
    ext: str
    task_id: str


Progress = Callable[[int, str], None]


class Meshy:
    name = "meshy"

    def __init__(self, key: str, http: httpx.Client, model: str = "latest") -> None:
        self.key, self.http, self.model = key, http, model

    def generate(self, image: bytes, mime: str, progress: Progress, deadline: float) -> Generated:
        headers = {"Authorization": f"Bearer {self.key}"}
        body = {
            "image_url": f"data:{mime};base64,{base64.b64encode(image).decode()}",
            "ai_model": self.model,
            "should_texture": False,
            "target_formats": ["stl"],
        }
        resp = self.http.post(MESHY_URL, json=body, headers=headers)
        if resp.status_code >= 300:
            raise _http_error("Meshy", resp)
        task_id = str(resp.json()["result"])
        while time.monotonic() < deadline:
            resp = self.http.get(f"{MESHY_URL}/{task_id}", headers=headers)
            if resp.status_code >= 300:
                raise _http_error("Meshy", resp)
            task = resp.json()
            status = task.get("status")
            if status == "SUCCEEDED":
                url = (task.get("model_urls") or {}).get("stl")
                if not url:
                    raise ProviderError("Meshy terminó pero no devolvió STL.", retryable=True)
                return Generated(self.http.get(url).raise_for_status().content, ".stl", task_id)
            if status in ("FAILED", "CANCELED"):
                msg = (task.get("task_error") or {}).get("message") or status
                raise ProviderError(f"Meshy no pudo generar el modelo: {msg}", retryable=False)
            progress(20 + int(0.6 * float(task.get("progress") or 0)), f"Meshy: {status}")
            time.sleep(POLL_SECONDS)
        raise ProviderError("Meshy no terminó a tiempo.", retryable=True)


class Tripo:
    name = "tripo"

    def __init__(self, key: str, http: httpx.Client, model: str = "v3.1-20260211") -> None:
        self.key, self.http, self.model = key, http, model

    def _data(self, resp: httpx.Response) -> dict[str, Any]:
        if resp.status_code >= 300:
            raise _http_error("Tripo", resp)
        body = resp.json()
        if body.get("code") not in (0, None):
            raise ProviderError(
                f"Tripo respondió código {body.get('code')}: {body.get('message', '')}",
                retryable=False,
            )
        return body.get("data") or {}

    def generate(self, image: bytes, mime: str, progress: Progress, deadline: float) -> Generated:
        auth = {"Authorization": f"Bearer {self.key}"}
        ext = "png" if "png" in mime else "jpg"
        token = self._data(
            self.http.post(
                f"{TRIPO_URL}/files", headers=auth, files={"file": (f"foto.{ext}", image, mime)}
            )
        )["file_token"]
        task_id = str(
            self._data(
                self.http.post(
                    f"{TRIPO_URL}/generation/image-to-model",
                    headers=auth,
                    json={"input": token, "model": self.model, "texture": False, "pbr": False},
                )
            )["task_id"]
        )
        while time.monotonic() < deadline:
            task = self._data(self.http.get(f"{TRIPO_URL}/tasks/{task_id}", headers=auth))
            status = task.get("status")
            if status == "success":
                url = (task.get("output") or {}).get("model_url")
                if not url:
                    raise ProviderError("Tripo terminó pero no devolvió modelo.", retryable=True)
                return Generated(self.http.get(url).raise_for_status().content, ".glb", task_id)
            if status in ("failed", "cancelled", "banned", "expired"):
                raise ProviderError(
                    f"Tripo no pudo generar el modelo: {task.get('error_message') or status}",
                    retryable=False,
                )
            progress(20 + int(0.6 * float(task.get("progress") or 0)), f"Tripo: {status}")
            time.sleep(POLL_SECONDS)
        raise ProviderError("Tripo no terminó a tiempo.", retryable=True)


def provider_from_env(
    env: Mapping[str, str], http: httpx.Client, wanted: str | None = None
) -> Meshy | Tripo:
    wanted = (wanted or env.get("IMAGE_TO_3D_PROVIDER") or "").lower() or None
    meshy, tripo = env.get("MESHY_API_KEY"), env.get("TRIPO_API_KEY")
    if wanted in (None, "meshy") and meshy:
        return Meshy(meshy, http, env.get("MESHY_AI_MODEL") or "latest")
    if wanted in (None, "tripo") and tripo:
        return Tripo(tripo, http, env.get("TRIPO_MODEL") or "v3.1-20260211")
    which = f" para {wanted}" if wanted else ""
    raise JobFailure(
        f"No hay llave de API{which} para convertir imágenes a 3D. "
        "Agrega MESHY_API_KEY o TRIPO_API_KEY al entorno del worker y reinícialo."
    )


def to_print_stl(data: bytes, ext: str, height_mm: float) -> tuple[bytes, list[float]]:
    """Z-up STL scaled to the requested height, centered and resting on the bed."""
    loaded = trimesh.load(io.BytesIO(data), file_type=ext[1:], process=True, force="mesh")
    mesh = (
        loaded
        if isinstance(loaded, trimesh.Trimesh)
        else trimesh.util.concatenate(list(loaded.geometry.values()))
    )
    if ext == ".glb":
        mesh.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))
    lo, hi = mesh.bounds
    size = hi - lo
    if size[2] <= 0:
        raise JobFailure("El proveedor devolvió una malla plana; prueba con otra foto.")
    mesh.apply_scale(height_mm / float(size[2]))
    lo, hi = mesh.bounds
    mesh.apply_translation([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]])
    return mesh.export(file_type="stl"), [round(float(v), 1) for v in mesh.extents]


def run(
    ctx: JobContext, env: Mapping[str, str] | None = None, http: httpx.Client | None = None
) -> dict[str, Any]:
    p = ctx.payload
    image_path = require(p, "image_path")
    height = float(p.get("target_height_mm") or 60)
    if not 5 <= height <= 250:
        raise JobFailure(
            f"La altura pedida es {height:g} mm; usa entre 5 y 250 mm para que quepa en la P2S."
        )
    client = http or httpx.Client(timeout=60, verify=ssl_context(), follow_redirects=True)
    provider = provider_from_env(env if env is not None else os.environ, client, p.get("provider"))
    bucket, obj = (
        image_path.split(":", 1) if ":" in image_path else (ctx.settings.models_bucket, image_path)
    )
    try:
        image = ctx.db.download(bucket, obj)
    except Exception as exc:  # noqa: BLE001
        raise JobFailure(f"No pude descargar la foto {image_path}: {exc}", retryable=True) from exc
    mime = (
        "image/png"
        if image[:8] == b"\x89PNG\r\n\x1a\n"
        else "image/webp"
        if image[8:12] == b"WEBP"
        else "image/jpeg"
    )
    ctx.progress(10, f"Enviando la foto a {provider.name}")
    started = time.monotonic()
    try:
        gen = provider.generate(
            image, mime, ctx.progress, time.monotonic() + ctx.remaining_seconds() - 30
        )
    except ProviderError as exc:
        raise JobFailure(str(exc), retryable=exc.retryable) from exc
    except httpx.HTTPError as exc:
        raise JobFailure(f"Falló la conexión con {provider.name}: {exc}", retryable=True) from exc
    ctx.progress(85, "Guardando el modelo")
    stl, size = to_print_stl(gen.data, gen.ext, height)

    name = str(p.get("name") or "Modelo desde foto")[:120]
    slug = f"{slugify(name) or 'modelo-foto'}-{ctx.id[:8]}"
    model = ctx.db.insert(
        "models",
        {
            "name": name,
            "slug": slug,
            "source_type": "ai_generated",
            "license": "own",
            "author": "Generado con IA",
            "tags": ["ia", provider.name],
        },
    )
    source_path = ctx.db.upload(
        ctx.settings.models_bucket, f"{model['id']}/v1/source.stl", stl, "model/stl"
    )
    version = ctx.db.insert(
        "model_versions",
        {
            "model_id": model["id"],
            "version": 1,
            "source_path": source_path,
            "change_summary": f"Generado desde foto con {provider.name} (tarea {gen.task_id}).",
        },
    )
    analyze_id = ctx.enqueue(
        "analyze_mesh",
        {"model_version_id": version["id"], "source_path": source_path, "source_format": "stl"},
        model_id=model["id"],
        model_version_id=version["id"],
    )
    return {
        "model_id": model["id"],
        "model_version_id": version["id"],
        "source_path": source_path,
        "analyze_job_id": analyze_id,
        "provider": provider.name,
        "provider_task_id": gen.task_id,
        "size_mm": size,
        "provider_seconds": round(time.monotonic() - started, 1),
        "warnings": [
            "Revisa la malla en el Lab: los modelos de IA suelen necesitar repair y no traen colores por parte."
        ],
    }
