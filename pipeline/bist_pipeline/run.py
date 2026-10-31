"""Günlük veri işi.

    python -m bist_pipeline.run                    # Supabase'e yazar (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    python -m bist_pipeline.run --dry-run out.json # yalnızca dosyaya yazar
    python -m bist_pipeline.run --dry-run out.json --limit 20
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
from datetime import UTC, date, datetime, timedelta
from typing import Any

from .macro import fetch_macro
from .metrics import apply_sector_differences, compute_stock, flag_stale_balances
from .model import Statement, Statements
from .sectors import fetch_sectors
from .statements import NoStatements, fetch_statements
from .store import Store, dumps
from .universe import fetch_universe

WORKERS = 3
ATTEMPTS = 3
RETRY_WAIT_SECONDS = 2.0
PAUSE_SECONDS = 0.2
MIN_UNIVERSE = 400
MIN_WITH_STATEMENTS = 300
MAX_ERROR_RATE = 0.20
PRICE_HISTORY_DAYS = 366


def fetch_one(code: str) -> tuple[str, Statements | None, str | None]:
    """(kod, tablolar, hata). Tablo yoksa hata değildir: (kod, None, None)."""
    for attempt in range(ATTEMPTS):
        try:
            statements = fetch_statements(code)
            time.sleep(PAUSE_SECONDS)
            return code, statements, None
        except NoStatements:
            return code, None, None
        except Exception as error:  # noqa: BLE001 - tek hisse işi durdurmaz
            if attempt == ATTEMPTS - 1:
                return code, None, f"{type(error).__name__}: {error}"[:300]
            time.sleep(RETRY_WAIT_SECONDS * (attempt + 1))
    return code, None, "unreachable"


def gate_failure(universe: int, with_statements: int, errors: int, missing_indexes: list[str]) -> str | None:
    """Eşik aşıldıysa nedenini döner; yazma yapılmaz."""
    if missing_indexes:
        # Eksik endeks hisseleri sessizce geniş sektöre kaydırır ve medyanları bozar.
        return f"Sektör endeksleri alınamadı: {', '.join(missing_indexes)}"
    if universe < MIN_UNIVERSE:
        return f"Hisse sayısı çok düşük: {universe} < {MIN_UNIVERSE}"
    if with_statements < MIN_WITH_STATEMENTS:
        return f"Tablosu gelen hisse çok az: {with_statements} < {MIN_WITH_STATEMENTS}"
    if errors / universe > MAX_ERROR_RATE:
        return f"Hata oranı çok yüksek: {errors}/{universe}"
    return None


def statement_rows(code: str, kind: str, statement: Statement) -> dict[str, Any]:
    return {
        "code": code,
        "kind": kind,
        "periods": statement.periods,
        "rows": [
            {"label": row.label, "indent": row.indent, "values": [row.values.get(p) for p in statement.periods]}
            for row in statement.rows
        ],
    }


def append_price(points: list[list[Any]], today: str, price: float | None) -> list[list[Any]]:
    """Bugünün kapanışını ekler veya günceller, bir yıldan eskisini atar."""
    cutoff = (date.fromisoformat(today) - timedelta(days=PRICE_HISTORY_DAYS)).isoformat()
    kept = [point for point in points if point[0] >= cutoff and point[0] != today]
    if price is not None:
        kept.append([today, price])
    return sorted(kept)


def collect(limit: int | None = None) -> dict[str, Any]:
    """Tüm veriyi belleğe çeker ve hesaplar; hiçbir yere yazmaz."""
    universe = fetch_universe()
    if limit:
        universe = universe[:limit]
    by_code = {stock["code"]: stock for stock in universe}
    sectors, missing_indexes = fetch_sectors()
    macro = fetch_macro()

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        fetched = list(pool.map(fetch_one, by_code))

    statements: dict[str, Statements] = {}
    no_statements: list[str] = []
    errors: dict[str, str] = {}
    for code, data, error in fetched:
        if error:
            errors[code] = error
        elif data is None:
            no_statements.append(code)
        else:
            statements[code] = data

    metrics: dict[str, dict[str, Any]] = {
        code: compute_stock(data, by_code[code]["market_cap"], by_code[code]["borsapy_pe"])
        for code, data in statements.items()
    }
    apply_sector_differences(metrics, sectors)
    flag_stale_balances(metrics)

    return {
        "universe": universe,
        "sectors": sectors,
        "missing_indexes": missing_indexes,
        "macro": macro,
        "statements": statements,
        "metrics": metrics,
        "no_statements": no_statements,
        "errors": errors,
    }


def write(store: Store, data: dict[str, Any], now: str) -> None:
    today = now[:10]
    statements: dict[str, Statements] = data["statements"]
    errors: dict[str, str] = data["errors"]
    codes = {stock["code"] for stock in data["universe"]}

    store.upsert("macro", data["macro"], "key")

    stock_rows = []
    for stock in data["universe"]:
        code = stock["code"]
        row = {
            **stock,
            "sector": data["sectors"].get(code),
            "active": True,
            "updated_at": now,
        }
        if code in statements:
            row["is_financial"] = statements[code].group != "XI_29"
            row["financial_group"] = statements[code].group
            row["statements_updated_at"] = now
        stock_rows.append(row)
    for group in _same_keys(stock_rows):
        store.upsert("stocks", group, "code")
    store.deactivate(store.active_codes() - codes)

    rows = []
    for code, item in statements.items():
        rows.append(statement_rows(code, "income", item.income))
        rows.append(statement_rows(code, "balance", item.balance))
        rows.append(statement_rows(code, "cashflow", item.cashflow))
    store.upsert("statements", rows, "code,kind")

    existing = store.price_points()
    store.upsert(
        "prices",
        [
            {"code": stock["code"], "points": append_price(existing.get(stock["code"], []), today, stock["price"])}
            for stock in data["universe"]
        ],
        "code",
    )

    store.upsert(
        "metrics",
        [{"code": code, **row, "updated_at": now} for code, row in data["metrics"].items()],
        "code",
    )
    if errors:
        store.mark_stale(sorted(errors))


def _same_keys(rows: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """PostgREST toplu istekte tüm satırların aynı alanlara sahip olmasını ister."""
    groups: dict[tuple[str, ...], list[dict[str, Any]]] = {}
    for row in rows:
        groups.setdefault(tuple(sorted(row)), []).append(row)
    return list(groups.values())


def summary(data: dict[str, Any]) -> dict[str, Any]:
    return {
        "stock_count": len(data["universe"]),
        "with_statements": len(data["statements"]),
        "no_statement_count": len(data["no_statements"]),
        "error_count": len(data["errors"]),
    }


def dry_run_payload(data: dict[str, Any], seconds: float) -> dict[str, Any]:
    return {
        "summary": {**summary(data), "seconds": round(seconds), "missing_indexes": data["missing_indexes"]},
        "universe": data["universe"],
        "sectors": data["sectors"],
        "macro": data["macro"],
        "metrics": data["metrics"],
        "statements": {code: asdict(item) for code, item in data["statements"].items()},
        "no_statements": data["no_statements"],
        "errors": data["errors"],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="BIST veri işi")
    parser.add_argument("--dry-run", metavar="DOSYA", help="Supabase yerine bu dosyaya yazar")
    parser.add_argument("--limit", type=int, help="Yalnızca ilk N hisse (deneme için)")
    args = parser.parse_args(argv)

    started = time.monotonic()
    now = datetime.now(UTC).isoformat()

    if args.dry_run:
        data = collect(args.limit)
        with open(args.dry_run, "w", encoding="utf-8") as file:
            file.write(dumps(dry_run_payload(data, time.monotonic() - started)))
        print(json.dumps(summary(data), ensure_ascii=False))
        return 0

    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli", file=sys.stderr)
        return 2

    store = Store(url, key)
    snapshot_id = store.create_snapshot({"started_at": now, "status": "running"})
    try:
        data = collect(args.limit)
        counts = summary(data)
        log = {"errors": data["errors"], "missing_indexes": data["missing_indexes"]}
        failure = gate_failure(
            counts["stock_count"], counts["with_statements"], counts["error_count"], data["missing_indexes"]
        )
        if failure:
            log["failure"] = failure
            status = "failed"
        else:
            write(store, data, now)
            status = "success"
    except Exception as error:
        store.update_snapshot(
            snapshot_id,
            {
                "status": "failed",
                "finished_at": datetime.now(UTC).isoformat(),
                "log": {"failure": f"{type(error).__name__}: {error}"[:1000]},
            },
        )
        raise

    store.update_snapshot(
        snapshot_id,
        {
            "status": status,
            "finished_at": datetime.now(UTC).isoformat(),
            "stock_count": counts["stock_count"],
            "no_statement_count": counts["no_statement_count"],
            "error_count": counts["error_count"],
            "log": log,
        },
    )
    print(json.dumps({**counts, "status": status}, ensure_ascii=False))
    return 0 if status == "success" else 1


if __name__ == "__main__":
    sys.exit(main())
