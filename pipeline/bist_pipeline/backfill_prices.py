"""1 yıllık fiyat geçmişini bir kez doldurur. Hisse başına ~2 sn; tüm borsa ~20 dk.

    python -m bist_pipeline.backfill_prices
"""

from __future__ import annotations

import os
import sys
import time
from typing import Any

import borsapy as bp

from .store import Store
from .universe import fetch_universe

BATCH_SIZE = 50


def closes_by_code(codes: list[str]) -> dict[str, list[list[Any]]]:
    frame = bp.download(codes, period="1y", progress=False) if _supports_progress() else bp.download(codes, period="1y")
    closes = frame["Close"] if "Close" in frame.columns.get_level_values(0) else frame.xs("Close", axis=1, level=1)
    result: dict[str, list[list[Any]]] = {}
    for code in closes.columns:
        series = closes[code].dropna()
        result[str(code)] = [[index.date().isoformat(), float(value)] for index, value in series.items()]
    return result


def _supports_progress() -> bool:
    import inspect

    return "progress" in inspect.signature(bp.download).parameters


def main() -> int:
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli", file=sys.stderr)
        return 2
    store = Store(url, key)
    codes = sorted(stock["code"] for stock in fetch_universe())
    written = failed = 0
    for start in range(0, len(codes), BATCH_SIZE):
        batch = codes[start : start + BATCH_SIZE]
        try:
            points = closes_by_code(batch)
        except Exception as error:  # noqa: BLE001 - bir grup hatası diğerlerini durdurmaz
            failed += len(batch)
            print(f"{batch[0]}..{batch[-1]}: {type(error).__name__}: {error}", file=sys.stderr)
            continue
        rows = [{"code": code, "points": value} for code, value in points.items() if value]
        store.upsert("prices", rows, "code")
        written += len(rows)
        print(f"{start + len(batch)}/{len(codes)}", flush=True)
        time.sleep(1)
    print(f"yazılan: {written}, hatalı: {failed}")
    return 0 if written else 1


if __name__ == "__main__":
    sys.exit(main())
