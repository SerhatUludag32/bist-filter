"""Paylaşılan veri tipleri ve dönem yardımcıları."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Row:
    label: str
    indent: int
    values: dict[str, float | None]


@dataclass
class Statement:
    """Kaynaktaki satır sırasını koruyan tablo. Dönemler yeniden eskiye sıralıdır."""

    periods: list[str]
    rows: list[Row] = field(default_factory=list)

    def find(self, label: str, after: str | None = None, before: str | None = None) -> Row | None:
        """Etikete göre ilk satırı bulur; `after` ve `before` aramayı o bölümle sınırlar."""
        started = after is None
        for row in self.rows:
            if not started:
                started = row.label == after
                continue
            if before is not None and row.label == before:
                return None
            if row.label == label:
                return row
        return None


@dataclass
class Statements:
    group: str
    income: Statement
    balance: Statement
    cashflow: Statement


def parse_period(period: str) -> tuple[int, int]:
    year, quarter = period.split("Q")
    return int(year), int(quarter)


def format_period(year: int, quarter: int) -> str:
    return f"{year}Q{quarter}"


def year_before(period: str) -> str:
    year, quarter = parse_period(period)
    return format_period(year - 1, quarter)


def quarters_between(newer: str, older: str) -> int:
    new_year, new_quarter = parse_period(newer)
    old_year, old_quarter = parse_period(older)
    return (new_year - old_year) * 4 + new_quarter - old_quarter
