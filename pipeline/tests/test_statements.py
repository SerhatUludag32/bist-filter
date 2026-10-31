from datetime import date

from bist_pipeline.sectors import assign_sectors
from bist_pipeline.statements import merge_items, periods_to_fetch


def item(code, label, *values):
    return {"itemCode": code, "itemDescTr": label, **{f"value{i}": v for i, v in enumerate(values, 1)}}


def test_periods_start_from_last_completed_quarter():
    assert periods_to_fetch(date(2026, 10, 31))[:2] == [(2026, 9), (2026, 6)]
    assert periods_to_fetch(date(2026, 1, 5))[0] == (2025, 12)
    assert periods_to_fetch(date(2026, 4, 1))[0] == (2026, 3)
    assert len(periods_to_fetch(date(2026, 10, 31))) == 12


def test_duplicate_labels_do_not_multiply_across_batches():
    """borsapy'de 12 dönemde iki 'Finansal Borçlar' satırı 8 satıra çıkıyordu."""
    first = [(2026, 6), (2026, 3)]
    second = [(2025, 12), (2025, 9)]
    batches = [
        (first, [item("2A", "  Finansal Borçlar", 15, 14), item("2B", "  Finansal Borçlar", 47, 43)]),
        (second, [item("2A", "  Finansal Borçlar", 13, 11), item("2B", "  Finansal Borçlar", 46, 37)]),
    ]
    result = merge_items(batches, "balance")
    assert [row.label for row in result.rows] == ["Finansal Borçlar", "Finansal Borçlar"]
    assert result.rows[1].values == {"2026Q2": 47.0, "2026Q1": 43.0, "2025Q4": 46.0, "2025Q3": 37.0}


def test_repeated_code_and_label_stay_separate_rows():
    batch = [((2026, 6),), [item("2A", "X", 1), item("2A", "X", 2)]]
    result = merge_items([(list(batch[0]), batch[1])], "balance")
    assert [row.values["2026Q2"] for row in result.rows] == [1.0, 2.0]


def test_source_row_order_is_kept():
    batch = ([(2026, 6)], [item("3B", "Zeta", 1), item("3A", "Alfa", 2)])
    assert [row.label for row in merge_items([batch], "income").rows] == ["Zeta", "Alfa"]


def test_unreleased_period_with_only_zero_or_null_values_is_dropped():
    batch = ([(2026, 9), (2026, 6)], [item("3A", "Satış", 0, 10), item("3B", "Kâr", None, 2)])
    assert merge_items([batch], "income").periods == ["2026Q2"]


def test_all_zero_rows_are_dropped_but_real_zero_in_active_row_is_kept():
    batch = ([(2026, 6), (2026, 3)], [item("3A", "Boş", 0, 0), item("3B", "Satış", 0, 5), item("3C", "Maliyet", 3, 4)])
    result = merge_items([batch], "income")
    assert [row.label for row in result.rows] == ["Satış", "Maliyet"]
    assert result.rows[0].values["2026Q2"] == 0.0


def test_kinds_are_split_by_item_code_and_indent_is_recorded():
    batch = (
        [(2026, 6)],
        [item("1A", "Varlık", 1), item("2A", "  Borç", 2), item("3A", "Satış", 3), item("4A", "Nakit", 4)],
    )
    assert [r.label for r in merge_items([batch], "balance").rows] == ["Varlık", "Borç"]
    assert merge_items([batch], "balance").rows[1].indent == 2
    assert [r.label for r in merge_items([batch], "cashflow").rows] == ["Nakit"]


def test_stock_gets_the_narrowest_index_sector():
    sectors = assign_sectors({"XUSIN": ["ACSEL", "AAA"], "XKMYA": ["ACSEL"]})
    assert sectors == {"ACSEL": "Kimya ve Petrol", "AAA": "Diğer Sanayi"}
