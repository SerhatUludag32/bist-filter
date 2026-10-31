"""Supabase'e PostgREST üzerinden toplu yazma. Yalnızca service-role anahtarıyla çalışır."""

from __future__ import annotations

import json
import math
from typing import Any

import httpx

CHUNK_SIZE = 200
TIMEOUT_SECONDS = 60


class Store:
    def __init__(self, url: str, service_key: str) -> None:
        self._client = httpx.Client(
            base_url=f"{url.rstrip('/')}/rest/v1",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
            },
            timeout=TIMEOUT_SECONDS,
        )

    def upsert(self, table: str, rows: list[dict[str, Any]], on_conflict: str) -> None:
        for start in range(0, len(rows), CHUNK_SIZE):
            response = self._client.post(
                f"/{table}",
                params={"on_conflict": on_conflict},
                headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                content=dumps(rows[start : start + CHUNK_SIZE]),
            )
            response.raise_for_status()

    def create_snapshot(self, row: dict[str, Any]) -> int:
        response = self._client.post(
            "/snapshots",
            headers={"Prefer": "return=representation"},
            content=dumps(row),
        )
        response.raise_for_status()
        return int(response.json()[0]["id"])

    def update_snapshot(self, snapshot_id: int, row: dict[str, Any]) -> None:
        response = self._client.patch(
            "/snapshots",
            params={"id": f"eq.{snapshot_id}"},
            headers={"Prefer": "return=minimal"},
            content=dumps(row),
        )
        response.raise_for_status()

    def active_codes(self) -> set[str]:
        response = self._client.get("/stocks", params={"select": "code", "active": "eq.true", "limit": "5000"})
        response.raise_for_status()
        return {row["code"] for row in response.json()}

    def deactivate(self, codes: set[str]) -> None:
        if not codes:
            return
        quoted = ",".join(f'"{code}"' for code in sorted(codes))
        response = self._client.patch(
            "/stocks",
            params={"code": f"in.({quoted})"},
            headers={"Prefer": "return=minimal"},
            content=dumps({"active": False}),
        )
        response.raise_for_status()

    def mark_stale(self, codes: list[str]) -> None:
        """Bu çalışmada tablosu alınamayan hisselerin eski metriklerine `eski_veri` ekler."""
        response = self._client.post("/rpc/mark_stale", content=dumps({"stock_codes": codes}))
        response.raise_for_status()

    def price_points(self) -> dict[str, list[list[Any]]]:
        response = self._client.get("/prices", params={"select": "code,points", "limit": "5000"})
        response.raise_for_status()
        return {row["code"]: row["points"] for row in response.json()}


def dumps(value: Any) -> str:
    """NaN ve sonsuzu null yapar; PostgREST geçersiz JSON'u reddeder."""
    return json.dumps(_clean(value), ensure_ascii=False, allow_nan=False)


def _clean(value: Any) -> Any:
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, dict):
        return {key: _clean(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_clean(item) for item in value]
    return value
