"""Hisse evreni, fiyat, piyasa değeri ve F/K: tek toplu çağrı."""

from __future__ import annotations

from typing import Any

import borsapy as bp

MILLION = 1_000_000


def fetch_universe() -> list[dict[str, Any]]:
    screener = bp.Screener()
    # Kaynak min/max boşken hata veriyor; aralıklar her hisseyi kapsayacak kadar geniş.
    screener.add_filter("price", min=0, max=1_000_000)
    screener.add_filter("market_cap", min=0, max=1_000_000_000)
    screener.add_filter("pe", min=-1_000_000, max=1_000_000)
    frame = screener.run()
    return [
        {
            "code": str(row["symbol"]),
            "name": str(row["name"]),
            "price": _number(row.get("criteria_7")),
            "market_cap": _scaled(row.get("criteria_8")),
            "borsapy_pe": _number(row.get("criteria_28")),
        }
        for row in frame.to_dict("records")
    ]


def _number(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if number != number else number


def _scaled(value: Any) -> float | None:
    number = _number(value)
    return None if number is None else number * MILLION
