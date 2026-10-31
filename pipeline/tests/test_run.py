from bist_pipeline.model import Row, Statement
from bist_pipeline.run import append_price, gate_failure, statement_rows
from bist_pipeline.store import dumps


def test_gate_passes_healthy_run():
    assert gate_failure(617, 550, 5, []) is None


def test_gate_blocks_thin_or_broken_runs():
    assert "Hisse sayısı" in gate_failure(100, 90, 0, [])
    assert "Tablosu" in gate_failure(617, 100, 0, [])
    assert "Hata oranı" in gate_failure(617, 400, 200, [])
    assert "XGIDA" in gate_failure(617, 550, 0, ["XGIDA"])


def test_price_append_replaces_same_day_and_drops_old_points():
    points = [["2025-01-01", 1.0], ["2026-10-30", 2.0], ["2026-10-31", 3.0]]
    assert append_price(points, "2026-10-31", 4.0) == [["2026-10-30", 2.0], ["2026-10-31", 4.0]]


def test_price_append_starts_history_for_new_stock():
    assert append_price([], "2026-10-31", 4.0) == [["2026-10-31", 4.0]]


def test_statement_rows_keep_order_and_align_values_to_periods():
    statement = Statement(["2026Q2", "2026Q1"], [Row("B", 2, {"2026Q2": 1.0}), Row("A", 0, {"2026Q1": 2.0})])
    assert statement_rows("X", "income", statement)["rows"] == [
        {"label": "B", "indent": 2, "values": [1.0, None]},
        {"label": "A", "indent": 0, "values": [None, 2.0]},
    ]


def test_dumps_turns_nan_into_null():
    assert dumps({"a": float("nan"), "b": [float("inf"), 1.0]}) == '{"a": null, "b": [null, 1.0]}'
