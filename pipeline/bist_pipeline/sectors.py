"""Hisse → sektör haritası: BIST alt endeksleri, dardan genişe."""

from __future__ import annotations

import borsapy as bp

SECTOR_INDEXES: list[tuple[str, str]] = [
    ("XBANK", "Bankacılık"),
    ("XSGRT", "Sigorta"),
    ("XFINK", "Finansal Kiralama"),
    ("XGMYO", "GYO"),
    ("XAKUR", "Aracı Kurum"),
    ("XHOLD", "Holding"),
    ("XELKT", "Elektrik"),
    ("XILTM", "İletişim"),
    ("XTRZM", "Turizm"),
    ("XULAS", "Ulaştırma"),
    ("XSPOR", "Spor"),
    ("XBLSM", "Bilişim"),
    ("XGIDA", "Gıda"),
    ("XKAGT", "Kağıt"),
    ("XTEKS", "Tekstil"),
    ("XTAST", "Taş ve Toprak"),
    ("XMANA", "Metal Ana"),
    ("XMESY", "Metal Eşya ve Makine"),
    ("XKMYA", "Kimya ve Petrol"),
    ("XINSA", "İnşaat"),
    ("XTCRT", "Ticaret"),
    ("XUSIN", "Diğer Sanayi"),
    ("XUHIZ", "Diğer Hizmetler"),
    ("XUMAL", "Diğer Mali"),
    ("XUTEK", "Diğer Teknoloji"),
]


def assign_sectors(components: dict[str, list[str]]) -> dict[str, str]:
    """Saf eşleme: hisse, listede ilk geçtiği endeksin sektörünü alır."""
    result: dict[str, str] = {}
    for index_code, sector in SECTOR_INDEXES:
        for code in components.get(index_code, []):
            result.setdefault(code, sector)
    return result


def fetch_sectors() -> tuple[dict[str, str], list[str]]:
    """(hisse → sektör, alınamayan endeksler)."""
    components: dict[str, list[str]] = {}
    missing: list[str] = []
    for index_code, _ in SECTOR_INDEXES:
        try:
            components[index_code] = [item["symbol"] for item in bp.Index(index_code).components]
        except Exception:
            missing.append(index_code)
        if not components.get(index_code) and index_code not in missing:
            missing.append(index_code)
    return assign_sectors(components), missing
