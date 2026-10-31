"""ÜFE ve TÜFE yıllık değişim."""

from __future__ import annotations

from typing import Any

import borsapy as bp


def fetch_macro() -> list[dict[str, Any]]:
    inflation = bp.Inflation()
    series = (("ufe_12", inflation.ufe), ("tufe_12", inflation.tufe))
    result = []
    for key, fetch in series:
        frame = fetch()
        newest = frame.sort_index(ascending=False).iloc[0]
        as_of = frame.sort_index(ascending=False).index[0]
        result.append({"key": key, "value": float(newest["YearlyInflation"]), "as_of": as_of.date().isoformat()})
    return result
