"""Ham tablolardan metrik hesabı. Saf fonksiyonlar: ağ ve veritabanı yok.

Tablolar kümülatiftir; TTM kuralları spec'teki "Metrik kuralları" bölümündedir.
Veri yoksa değer None kalır, asla 0 yazılmaz.
"""

from __future__ import annotations

from collections import Counter
from statistics import median
from typing import Any

from .model import Row, Statement, Statements, format_period, parse_period, quarters_between, year_before

MIN_SECTOR_VALUES = 5
PE_DEVIATION_LIMIT = 0.10
STALE_BALANCE_QUARTERS = 2

BANK_PROFIT = "23.1 Grubun Karı/Zararı"
BANK_EQUITY = "XVI. ÖZKAYNAKLAR"
BANK_MINORITY = "16.5 Azınlık Payları"
INSURER_PROFIT = "N- Dönem Net Karı veya Zararı"
INSURER_EQUITY = "Özsermaye Toplamı"
INSURER_MINORITY = "G-Azınlık Payları"


def ttm(row: Row | None, period: str) -> tuple[float | None, list[dict[str, Any]]]:
    """Kümülatif satırdan son 12 ay. Dönem eksikse (None, []) döner."""
    if row is None:
        return None, []
    year, quarter = parse_period(period)
    if quarter == 4:
        value = row.values.get(period)
        return (None, []) if value is None else (value, [_term(row.label, period, value)])

    prior_year_end = format_period(year - 1, 4)
    prior_same = year_before(period)
    current = row.values.get(period)
    year_end = row.values.get(prior_year_end)
    same = row.values.get(prior_same)
    if current is None or year_end is None or same is None:
        return None, []
    return year_end + current - same, [
        _term(row.label, prior_year_end, year_end),
        _term(row.label, period, current),
        _term(f"− {row.label}", prior_same, same),
    ]


def _term(label: str, period: str | None, value: float | None) -> dict[str, Any]:
    return {"label": label, "period": period, "value": value}


def _with_subtotal(label: str, terms: list[dict[str, Any]], total: float | None) -> list[dict[str, Any]]:
    return [*terms, _term(f"= {label}", None, total)] if terms else []


def latest_period(statement: Statement) -> str | None:
    return statement.periods[0] if statement.periods else None


def _at(row: Row | None, period: str) -> float | None:
    return None if row is None else row.values.get(period)


def _reported(row: Row | None, period: str, statement_present: bool) -> float | None:
    if row is None:
        return 0.0 if statement_present else None
    return row.values.get(period)


def _ratio(numerator: float | None, denominator: float | None) -> float | None:
    if numerator is None or denominator is None or denominator <= 0:
        return None
    return numerator / denominator


def _growth(current: float | None, previous: float | None) -> float | None:
    if current is None or previous is None or previous <= 0:
        return None
    return (current / previous - 1) * 100


def _sum(*values: float | None) -> float | None:
    if any(value is None for value in values):
        return None
    return sum(values)  # type: ignore[arg-type]


def _financial_rows(statements: Statements) -> tuple[Row | None, Row | None, Row | None]:
    """UFRS: (net kâr, toplam özkaynak, azınlık payı) satırları."""
    income, balance = statements.income, statements.balance
    bank_equity = balance.find(BANK_EQUITY)
    if bank_equity is not None:
        return income.find(BANK_PROFIT), bank_equity, balance.find(BANK_MINORITY)
    return income.find(INSURER_PROFIT), balance.find(INSURER_EQUITY), balance.find(INSURER_MINORITY)


def _parent_equity(equity_row: Row | None, minority: Row | None, period: str) -> float | None:
    total = _at(equity_row, period)
    return None if total is None else total - (_at(minority, period) or 0.0)


def compute_stock(
    statements: Statements,
    market_cap: float | None,
    borsapy_pe: float | None,
) -> dict[str, Any]:
    """Bir hissenin sektörden bağımsız metrikleri."""
    is_financial = statements.group != "XI_29"
    income, balance, cashflow = statements.income, statements.balance, statements.cashflow
    period = latest_period(income)

    result: dict[str, Any] = {
        "latest_period": period,
        "net_kar_buyume": None,
        "satis_buyume": None,
        "fiyat_kazanc_orani": None,
        "cari_oran": None,
        "toplam_borc": None,
        "ozsermaye": None,
        "net_borc": None,
        "favok": None,
        "roe": None,
        "brut_marj": None,
        "inputs": {},
        "flags": [],
    }
    if period is None:
        return result

    inputs: dict[str, Any] = result["inputs"]
    flags: list[str] = result["flags"]
    previous = year_before(period)

    if is_financial:
        profit_row, equity_row, minority_row = _financial_rows(statements)
    else:
        profit_row = income.find("Ana Ortaklık Payları")
        equity_row = balance.find("Ana Ortaklığa Ait Özkaynaklar")
        minority_row = None
    equity = _parent_equity(equity_row, minority_row, period)
    previous_equity = _parent_equity(equity_row, minority_row, previous)
    equity_label = equity_row.label if equity_row else "Özkaynak"
    equity_terms = [_term(equity_label, period, equity)] if equity is not None else []

    profit, profit_terms = ttm(profit_row, period)
    previous_profit, previous_profit_terms = ttm(profit_row, previous)
    if profit_row is not None and (profit is None or previous_profit is None):
        flags.append("eksik_donem")

    result["net_kar_buyume"] = _growth(profit, previous_profit)
    inputs["net_kar_buyume"] = {
        "formula": "Son 12 ay net kâr / önceki 12 ay net kâr − 1",
        "terms": _with_subtotal("Son 12 ay", profit_terms, profit)
        + _with_subtotal("Önceki 12 ay", previous_profit_terms, previous_profit),
    }

    if profit not in (None, 0) and market_cap is not None:
        result["fiyat_kazanc_orani"] = market_cap / profit
    inputs["fiyat_kazanc_orani"] = {
        "formula": "Piyasa değeri / son 12 ay net kâr",
        "terms": [_term("Piyasa değeri", None, market_cap), *profit_terms],
    }

    ours = result["fiyat_kazanc_orani"]
    if ours is not None and borsapy_pe is not None and borsapy_pe > 0:
        if abs(ours - borsapy_pe) / borsapy_pe > PE_DEVIATION_LIMIT:
            flags.append("fk_sapma")

    result["ozsermaye"] = equity
    inputs["ozsermaye"] = {"formula": "Ana ortaklığa ait özkaynaklar", "terms": equity_terms}
    if equity is not None and equity <= 0:
        flags.append("negatif_ozsermaye")

    # Kaynak ROE'yi bu yıl ve geçen yılın aynı dönemi ortalamasıyla hesaplıyor (ölçüldü: medyan fark %0,02).
    # Geçen yıl yoksa (yeni halka arz) son özsermaye kullanılır ve formül metni bunu söyler.
    has_average = equity is not None and previous_equity is not None
    roe_base = (equity + previous_equity) / 2 if has_average else equity
    if profit is not None and equity is not None and equity > 0 and roe_base is not None and roe_base > 0:
        result["roe"] = profit / roe_base * 100
    inputs["roe"] = {
        "formula": (
            "Son 12 ay net kâr / ortalama özsermaye (bu yıl ve geçen yılın aynı dönemi)"
            if has_average
            else "Son 12 ay net kâr / son özsermaye (geçen yılın özsermayesi yok)"
        ),
        "terms": [
            *profit_terms,
            *equity_terms,
            *([_term(equity_label, previous, previous_equity)] if has_average else []),
        ],
    }

    if is_financial:
        return result

    sales_row = income.find("Satış Gelirleri")
    gross_row = income.find("BRÜT KAR (ZARAR)")
    sales, sales_terms = ttm(sales_row, period)
    previous_sales, previous_sales_terms = ttm(sales_row, previous)
    if sales_row is not None and (sales is None or previous_sales is None) and "eksik_donem" not in flags:
        flags.append("eksik_donem")
    result["satis_buyume"] = _growth(sales, previous_sales)
    inputs["satis_buyume"] = {
        "formula": "Son 12 ay satış / önceki 12 ay satış − 1",
        "terms": _with_subtotal("Son 12 ay", sales_terms, sales)
        + _with_subtotal("Önceki 12 ay", previous_sales_terms, previous_sales),
    }

    gross, gross_terms = ttm(gross_row, period)
    margin = _ratio(gross, sales)
    result["brut_marj"] = None if margin is None else margin * 100
    inputs["brut_marj"] = {"formula": "Son 12 ay brüt kâr / son 12 ay satış", "terms": gross_terms + sales_terms}

    current_assets = balance.find("Dönen Varlıklar")
    short_liabilities = balance.find("Kısa Vadeli Yükümlülükler")
    result["cari_oran"] = _ratio(_at(current_assets, period), _at(short_liabilities, period))
    inputs["cari_oran"] = {
        "formula": "Dönen varlıklar / kısa vadeli yükümlülükler",
        "terms": [
            _term("Dönen Varlıklar", period, _at(current_assets, period)),
            _term("Kısa Vadeli Yükümlülükler", period, _at(short_liabilities, period)),
        ],
    }

    # Tablo sabit şablondur; tüm değerleri 0 olan satırlar saklanmaz. Bilanço bu dönem için
    # varsa eksik borç veya nakit satırı kaynağın bildirdiği 0'dır, eksik veri değildir.
    has_balance = _at(current_assets, period) is not None and _at(short_liabilities, period) is not None
    short_debt = _reported(
        balance.find("Finansal Borçlar", after="Kısa Vadeli Yükümlülükler", before="Uzun Vadeli Yükümlülükler"),
        period,
        has_balance,
    )
    long_debt = _reported(
        balance.find("Finansal Borçlar", after="Uzun Vadeli Yükümlülükler", before="Özkaynaklar"),
        period,
        has_balance,
    )
    cash = _reported(balance.find("Nakit ve Nakit Benzerleri", before="Duran Varlıklar"), period, has_balance)
    total_debt = _sum(short_debt, long_debt)
    debt_terms = [
        _term("Kısa vadeli Finansal Borçlar", period, short_debt),
        _term("Uzun vadeli Finansal Borçlar", period, long_debt),
    ]
    result["toplam_borc"] = total_debt
    inputs["toplam_borc"] = {"formula": "Kısa + uzun vadeli finansal borçlar", "terms": debt_terms}
    result["net_borc"] = None if total_debt is None or cash is None else total_debt - cash
    inputs["net_borc"] = {
        "formula": "Toplam finansal borç − nakit ve nakit benzerleri",
        "terms": [*debt_terms, _term("Nakit ve Nakit Benzerleri", period, cash)],
    }

    # Net Faaliyet Kar/Zararı kaynağın FD/FAVÖK'üyle tutuyor (ölçüldü: medyan fark %0,25).
    operating, operating_terms = ttm(income.find("Net Faaliyet Kar/Zararı"), period)
    depreciation, depreciation_terms = ttm(cashflow.find("Amortisman & İtfa Payları"), period)
    result["favok"] = _sum(operating, depreciation)
    inputs["favok"] = {
        "formula": "Son 12 ay net faaliyet kârı + son 12 ay amortisman",
        "terms": operating_terms + depreciation_terms,
    }
    if result["favok"] is not None and result["favok"] <= 0:
        flags.append("negatif_favok")

    return result


def apply_sector_differences(rows: dict[str, dict[str, Any]], sectors: dict[str, str | None]) -> None:
    """Sektör farklarını ekler; `rows` içindeki her hisseyi yerinde günceller."""
    groups: dict[str, list[str]] = {}
    for code in rows:
        sector = sectors.get(code)
        if sector:
            groups.setdefault(sector, []).append(code)

    for code, row in rows.items():
        row.setdefault("ozsermaye_karlilik_sektor_yillik", None)
        row.setdefault("brut_kar_marji_sektor_yillik", None)
        if not sectors.get(code):
            row["flags"].append("sektor_yok")

    pairs = (("roe", "ozsermaye_karlilik_sektor_yillik"), ("brut_marj", "brut_kar_marji_sektor_yillik"))
    for sector, codes in groups.items():
        for source, target in pairs:
            values = [rows[code][source] for code in codes if rows[code][source] is not None]
            if len(values) < MIN_SECTOR_VALUES:
                continue
            middle = median(values)
            for code in codes:
                own = rows[code][source]
                if own is None:
                    continue
                rows[code][target] = own - middle
                rows[code]["inputs"][target] = {
                    "formula": f"Şirket − {sector} sektör medyanı ({len(values)} şirket)",
                    "terms": [_term("Şirket", None, own), _term("− Sektör medyanı", None, middle)],
                }


def flag_stale_balances(rows: dict[str, dict[str, Any]]) -> None:
    """Son dönemi, en yaygın son dönemden 2 çeyrek veya daha eski olanları işaretler."""
    periods = [row["latest_period"] for row in rows.values() if row["latest_period"]]
    if not periods:
        return
    common = Counter(periods).most_common(1)[0][0]
    for row in rows.values():
        period = row["latest_period"]
        if period and quarters_between(common, period) >= STALE_BALANCE_QUARTERS:
            row["flags"].append("eski_bilanco")
