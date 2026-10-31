from bist_pipeline.metrics import apply_sector_differences, compute_stock, flag_stale_balances, ttm
from bist_pipeline.model import Row, Statement, Statements

PERIODS = ["2026Q2", "2026Q1", "2025Q4", "2025Q3", "2025Q2", "2025Q1", "2024Q4", "2024Q3", "2024Q2"]


def series(label, q2_26, q4_25, q2_25, q4_24, q2_24, indent=0):
    return Row(
        label=label,
        indent=indent,
        values={"2026Q2": q2_26, "2025Q4": q4_25, "2025Q2": q2_25, "2024Q4": q4_24, "2024Q2": q2_24},
    )


def point(label, value):
    return Row(label=label, indent=0, values={"2026Q2": value})


def industrial(income_rows=None, balance_rows=None, cash_rows=None):
    income = income_rows or [
        series("Satış Gelirleri", 600, 1000, 400, 800, 300),
        series("BRÜT KAR (ZARAR)", 180, 300, 120, 240, 90),
        series("Net Faaliyet Kar/Zararı", 90, 150, 60, 120, 45),
        series("Ana Ortaklık Payları", 72, 120, 48, 90, 33),
    ]
    balance = balance_rows or [
        point("Dönen Varlıklar", 500),
        point("Nakit ve Nakit Benzerleri", 40),
        point("Kısa Vadeli Yükümlülükler", 250),
        point("Finansal Borçlar", 30),
        point("Uzun Vadeli Yükümlülükler", 100),
        point("Finansal Borçlar", 70),
        point("Ana Ortaklığa Ait Özkaynaklar", 400),
    ]
    cash = cash_rows or [series("Amortisman & İtfa Payları", 12, 20, 8, 16, 6)]
    return Statements(
        group="XI_29",
        income=Statement(periods=PERIODS, rows=income),
        balance=Statement(periods=PERIODS, rows=balance),
        cashflow=Statement(periods=PERIODS, rows=cash),
    )


def test_ttm_midyear_uses_prior_year_end_plus_current_minus_same_period():
    value, terms = ttm(series("X", 600, 1000, 400, 800, 300), "2026Q2")
    assert value == 1000 + 600 - 400
    assert [t["period"] for t in terms] == ["2025Q4", "2026Q2", "2025Q2"]


def test_ttm_year_end_is_the_reported_value():
    assert ttm(series("X", 600, 1000, 400, 800, 300), "2025Q4")[0] == 1000


def test_ttm_missing_period_is_none_not_zero():
    assert ttm(Row("X", 0, {"2026Q2": 600, "2025Q4": 1000}), "2026Q2") == (None, [])


def test_ttm_keeps_a_real_zero():
    assert ttm(Row("X", 0, {"2026Q2": 0.0, "2025Q4": 10.0, "2025Q2": 0.0}), "2026Q2")[0] == 10.0


def test_all_industrial_metrics():
    # Net kâr TTM 144, önceki TTM 105; satış 1200 / 900; brüt 360; faaliyet 180; amortisman 24.
    result = compute_stock(industrial(), market_cap=1440, borsapy_pe=10)
    assert round(result["net_kar_buyume"], 4) == round((144 / 105 - 1) * 100, 4)
    assert round(result["satis_buyume"], 4) == round((1200 / 900 - 1) * 100, 4)
    assert result["fiyat_kazanc_orani"] == 10
    assert result["cari_oran"] == 2
    assert result["toplam_borc"] == 100
    assert result["net_borc"] == 60
    assert result["ozsermaye"] == 400
    assert result["favok"] == 204
    assert result["roe"] == 36
    assert result["brut_marj"] == 30
    assert result["flags"] == []


def test_debt_is_read_from_the_right_sections_even_with_same_label():
    result = compute_stock(industrial(), market_cap=None, borsapy_pe=None)
    terms = result["inputs"]["toplam_borc"]["terms"]
    assert [t["value"] for t in terms] == [30, 70]


def test_debt_free_company_has_zero_debt_not_missing():
    balance = [
        point("Dönen Varlıklar", 500),
        point("Nakit ve Nakit Benzerleri", 40),
        point("Kısa Vadeli Yükümlülükler", 250),
        point("Ana Ortaklığa Ait Özkaynaklar", 400),
    ]
    result = compute_stock(industrial(balance_rows=balance), None, None)
    assert result["toplam_borc"] == 0
    assert result["net_borc"] == -40


def test_short_term_search_does_not_pick_the_long_term_debt_row():
    balance = [
        point("Dönen Varlıklar", 500),
        point("Kısa Vadeli Yükümlülükler", 250),
        point("Uzun Vadeli Yükümlülükler", 100),
        point("Finansal Borçlar", 70),
    ]
    terms = compute_stock(industrial(balance_rows=balance), None, None)["inputs"]["toplam_borc"]["terms"]
    assert [t["value"] for t in terms] == [0, 70]


def test_growth_is_empty_when_previous_ttm_is_not_positive():
    income = [
        series("Satış Gelirleri", 600, 1000, 400, 800, 300),
        series("Ana Ortaklık Payları", 72, 120, 5, -10, 5),  # önceki TTM: -10 + 5 - 5 = -10
    ]
    assert compute_stock(industrial(income_rows=income), None, None)["net_kar_buyume"] is None


def test_negative_equity_empties_roe_and_flags():
    balance = [point("Ana Ortaklığa Ait Özkaynaklar", -5)]
    result = compute_stock(industrial(balance_rows=balance), 1000, None)
    assert result["roe"] is None
    assert result["ozsermaye"] == -5
    assert "negatif_ozsermaye" in result["flags"]


def test_missing_data_stays_empty_never_zero():
    result = compute_stock(industrial(balance_rows=[point("Dönen Varlıklar", 5)]), 1000, None)
    assert result["toplam_borc"] is None
    assert result["net_borc"] is None
    assert result["cari_oran"] is None


def test_roe_uses_average_of_this_and_last_year_equity():
    balance = [Row("Ana Ortaklığa Ait Özkaynaklar", 0, {"2026Q2": 500, "2025Q2": 300})]
    result = compute_stock(industrial(balance_rows=balance), None, None)
    assert result["roe"] == 144 / 400 * 100
    assert "ortalama" in result["inputs"]["roe"]["formula"]


def test_negative_favok_flagged():
    income = [series("Net Faaliyet Kar/Zararı", -90, -150, -60, -120, -45)]
    assert "negatif_favok" in compute_stock(industrial(income_rows=income), None, None)["flags"]


def test_loss_keeps_negative_pe_and_zero_profit_is_empty():
    loss = [series("Ana Ortaklık Payları", -72, -120, -48, 90, 33)]
    assert compute_stock(industrial(income_rows=loss), 1440, None)["fiyat_kazanc_orani"] == 1440 / -144
    zero = [series("Ana Ortaklık Payları", 0, 0, 0, 90, 33)]
    assert compute_stock(industrial(income_rows=zero), 1440, None)["fiyat_kazanc_orani"] is None


def test_pe_deviation_flag():
    assert "fk_sapma" in compute_stock(industrial(), 1440, 8)["flags"]
    assert "fk_sapma" not in compute_stock(industrial(), 1440, 10.5)["flags"]
    assert "fk_sapma" not in compute_stock(industrial(), 1440, -3)["flags"]


def test_bank_metrics_use_bank_labels_and_skip_others():
    statements = Statements(
        group="UFRS",
        income=Statement(PERIODS, [series("23.1 Grubun Karı/Zararı", 60, 100, 40, 80, 30)]),
        balance=Statement(PERIODS, [point("XVI. ÖZKAYNAKLAR", 500), point("16.5 Azınlık Payları", 20)]),
        cashflow=Statement([], []),
    )
    result = compute_stock(statements, market_cap=1200, borsapy_pe=None)
    assert result["fiyat_kazanc_orani"] == 10
    assert result["ozsermaye"] == 480
    assert result["roe"] == 25
    assert result["satis_buyume"] is None
    assert result["favok"] is None


def test_insurer_labels():
    statements = Statements(
        group="UFRS",
        income=Statement(PERIODS, [series("N- Dönem Net Karı veya Zararı", 60, 100, 40, 80, 30)]),
        balance=Statement(PERIODS, [point("Özsermaye Toplamı", 500)]),
        cashflow=Statement([], []),
    )
    assert compute_stock(statements, 1200, None)["ozsermaye"] == 500


def test_no_periods_returns_empty_result():
    empty = Statements("XI_29", Statement([], []), Statement([], []), Statement([], []))
    assert compute_stock(empty, 100, 5)["net_kar_buyume"] is None


def _row(roe, margin):
    return {"roe": roe, "brut_marj": margin, "inputs": {}, "flags": [], "latest_period": "2026Q2"}


def test_sector_difference_is_against_median_of_at_least_five_values():
    rows = {f"S{i}": _row(10.0 * i, None) for i in range(1, 6)}
    apply_sector_differences(rows, {code: "Gıda" for code in rows})
    assert rows["S5"]["ozsermaye_karlilik_sektor_yillik"] == 20
    assert rows["S1"]["brut_kar_marji_sektor_yillik"] is None


def test_sector_with_too_few_values_or_unknown_stays_empty():
    rows = {f"S{i}": _row(10.0, 5.0) for i in range(4)}
    rows["X"] = _row(1.0, 1.0)
    apply_sector_differences(rows, {**{f"S{i}": "Gıda" for i in range(4)}, "X": None})
    assert rows["S0"]["ozsermaye_karlilik_sektor_yillik"] is None
    assert "sektor_yok" in rows["X"]["flags"]


def test_stale_balance_flagged_at_two_quarters():
    rows = {f"A{i}": _row(1, 1) for i in range(3)}
    rows["old"] = {**_row(1, 1), "latest_period": "2025Q4"}
    rows["ok"] = {**_row(1, 1), "latest_period": "2026Q1"}
    flag_stale_balances(rows)
    assert "eski_bilanco" in rows["old"]["flags"]
    assert "eski_bilanco" not in rows["ok"]["flags"]
