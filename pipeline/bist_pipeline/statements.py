"""İş Yatırım mali tablolarını çeker.

borsapy'nin `last_n > 4` yolu kullanılmaz: grupları etikete göre birleştirdiği için aynı
adlı satırlar çoğalır ve satır sırası bozulur. Tek istek üç tabloyu birden döndürdüğü için
ham yanıt doğrudan okunur. borsapy özel API'si kullanıldığı için sürüm sabittir.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from borsapy._providers.isyatirim import get_isyatirim_provider

from .model import Row, Statement, Statements, format_period, quarters_between

# UFRS_K konsolide, UFRS solo. Şirketlerin açıkladığı ve piyasanın izlediği rakam konsoliddir;
# solo yalnızca konsolide tablosu olmayan finansal şirketler için yedektir.
GROUPS = ("XI_29", "UFRS_K", "UFRS")
STALE_CONSOLIDATED_QUARTERS = 2
QUARTER_COUNT = 12
BATCH_SIZE = 4
KIND_PREFIXES = {"balance": ("1", "2"), "income": ("3",), "cashflow": ("4",)}


class NoStatements(Exception):
    """Şirketin bu kaynakta mali tablosu yok (hata değil)."""


def periods_to_fetch(today: date, count: int = QUARTER_COUNT) -> list[tuple[int, int]]:
    """Tamamlanmış son çeyrekten geriye (yıl, ay) çiftleri."""
    quarter = (today.month - 1) // 3
    year = today.year
    if quarter == 0:
        year, quarter = year - 1, 4
    result = []
    for _ in range(count):
        result.append((year, quarter * 3))
        quarter -= 1
        if quarter == 0:
            year, quarter = year - 1, 4
    return result


def _indent(label: str) -> int:
    return len(label) - len(label.lstrip(" "))


def merge_items(batches: list[tuple[list[tuple[int, int]], list[dict[str, Any]]]], kind: str) -> Statement:
    """Grupları satır sırasıyla birleştirir ve boş dönemleri atar."""
    prefixes = KIND_PREFIXES[kind]
    rows: list[Row] = []
    index: dict[tuple[str, str, int], Row] = {}

    for periods, items in batches:
        seen: dict[tuple[str, str], int] = {}
        for item in items:
            code = str(item.get("itemCode", ""))
            if not code.startswith(prefixes):
                continue
            raw = item.get("itemDescTr") or item.get("itemDescEng") or "?"
            label = raw.strip()
            # Aynı kod ve etiket ikinci kez geçebilir; sırayla eşlenir.
            occurrence = seen.get((code, label), 0)
            seen[(code, label)] = occurrence + 1
            key = (code, label, occurrence)
            row = index.get(key)
            if row is None:
                row = Row(label=label, indent=_indent(raw), values={})
                index[key] = row
                rows.append(row)
            for position, (year, month) in enumerate(periods, 1):
                value = item.get(f"value{position}")
                row.values[format_period(year, month // 3)] = _to_float(value)

    all_periods = sorted({period for row in rows for period in row.values}, reverse=True)
    periods = [p for p in all_periods if any(row.values.get(p) for row in rows)]
    for row in rows:
        row.values = {p: row.values.get(p) for p in periods}
    kept = [row for row in rows if any(value for value in row.values.values())]
    return Statement(periods=periods, rows=kept)


def _to_float(value: Any) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _fetch_batch(code: str, group: str, periods: list[tuple[int, int]]) -> list[dict[str, Any]]:
    provider = get_isyatirim_provider()
    params: dict[str, Any] = {"companyCode": code, "exchange": "TRY", "financialGroup": group}
    for position, (year, month) in enumerate(periods, 1):
        params[f"year{position}"] = year
        params[f"period{position}"] = month
    response = provider._get(f"{provider.BASE_URL}/Data.aspx/MaliTablo", params=params)
    data = response.json()
    return data.get("value") or [] if isinstance(data, dict) else []


def fetch_statements(code: str, today: date | None = None) -> Statements:
    """Bir hissenin tablolarını çeker. Hiçbir grupta yoksa NoStatements fırlatır."""
    periods = periods_to_fetch(today or date.today())
    batches_of_periods = [periods[i : i + BATCH_SIZE] for i in range(0, len(periods), BATCH_SIZE)]

    found: dict[str, Statements] = {}
    for group in GROUPS:
        batches = [(batch, _fetch_batch(code, group, batch)) for batch in batches_of_periods]
        income = merge_items(batches, "income")
        if not income.periods:
            continue
        found[group] = Statements(
            group=group,
            income=income,
            balance=merge_items(batches, "balance"),
            cashflow=merge_items(batches, "cashflow"),
        )
        if group == "XI_29":
            return found[group]

    consolidated, solo = found.get("UFRS_K"), found.get("UFRS")
    if consolidated and solo:
        newer_by = quarters_between(solo.income.periods[0], consolidated.income.periods[0])
        # Bir çeyreklik fark konsolidenin birkaç gün geç yayınlanmasıdır; daha fazlası terk edilmiş tablodur (AKGRT).
        return solo if newer_by >= STALE_CONSOLIDATED_QUARTERS else consolidated
    if consolidated or solo:
        return consolidated or solo
    raise NoStatements(code)
