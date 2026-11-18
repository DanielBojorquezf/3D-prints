"""Supabase access with the service role: PostgREST, RPC and Storage over plain httpx."""

from __future__ import annotations

from typing import Any, Protocol
from urllib.parse import quote

import httpx

from .config import Settings, ssl_context


class DbError(RuntimeError):
    pass


class Db(Protocol):
    """What jobs and the loop need. The real client and the test fake both implement it."""

    def rpc(self, fn: str, args: dict[str, Any]) -> Any: ...
    def select(self, table: str, query: dict[str, str]) -> list[dict[str, Any]]: ...
    def insert(
        self, table: str, row: dict[str, Any], *, on_conflict: str | None = None
    ) -> dict[str, Any]: ...
    def update(
        self, table: str, match: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]: ...
    def download(self, bucket: str, path: str) -> bytes: ...
    def upload(self, bucket: str, path: str, data: bytes, content_type: str) -> str: ...


def eq(value: object) -> str:
    return f"eq.{value}"


class SupabaseClient:
    def __init__(self, settings: Settings, *, timeout: float = 60.0) -> None:
        self.base = settings.supabase_url
        headers = {
            "apikey": settings.service_role_key,
            "Authorization": f"Bearer {settings.service_role_key}",
        }
        self.http = httpx.Client(headers=headers, timeout=timeout, verify=ssl_context())

    def close(self) -> None:
        self.http.close()

    def _check(self, resp: httpx.Response) -> httpx.Response:
        if resp.status_code >= 400:
            raise DbError(
                f"{resp.request.method} {resp.request.url.path} {resp.status_code}: {resp.text[:500]}"
            )
        return resp

    def rpc(self, fn: str, args: dict[str, Any]) -> Any:
        resp = self._check(self.http.post(f"{self.base}/rest/v1/rpc/{fn}", json=args))
        return resp.json() if resp.content else None

    def select(self, table: str, query: dict[str, str]) -> list[dict[str, Any]]:
        params = {"select": "*", **query}
        return self._check(self.http.get(f"{self.base}/rest/v1/{table}", params=params)).json()

    def insert(
        self, table: str, row: dict[str, Any], *, on_conflict: str | None = None
    ) -> dict[str, Any]:
        headers = {"Prefer": "return=representation"}
        params: dict[str, str] = {}
        if on_conflict:
            headers["Prefer"] += ",resolution=merge-duplicates"
            params["on_conflict"] = on_conflict
        resp = self._check(
            self.http.post(f"{self.base}/rest/v1/{table}", json=row, headers=headers, params=params)
        )
        return resp.json()[0]

    def update(
        self, table: str, match: dict[str, str], values: dict[str, Any]
    ) -> list[dict[str, Any]]:
        resp = self._check(
            self.http.patch(
                f"{self.base}/rest/v1/{table}",
                params=match,
                json=values,
                headers={"Prefer": "return=representation"},
            )
        )
        return resp.json()

    def download(self, bucket: str, path: str) -> bytes:
        url = f"{self.base}/storage/v1/object/{bucket}/{quote(path)}"
        return self._check(self.http.get(url)).content

    def upload(self, bucket: str, path: str, data: bytes, content_type: str) -> str:
        url = f"{self.base}/storage/v1/object/{bucket}/{quote(path)}"
        headers = {"Content-Type": content_type, "x-upsert": "true", "Cache-Control": "no-cache"}
        self._check(self.http.post(url, content=data, headers=headers))
        return path
