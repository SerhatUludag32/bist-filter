#!/usr/bin/env python3
"""filtre.py'yi referans alarak golden.json üretir. TS testleri bu dosyayı okur.

    python3 web/lib/formula/make_golden.py   (depo kökünden)
"""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

import filtre  # noqa: E402

FIELD_KEYS = {
    "netkarbuyume": "net_kar_buyume",
    "satisbuyume": "satis_buyume",
    "ozsermayekarliliksektoryillik": "ozsermaye_karlilik_sektor_yillik",
    "brutkarmarjisektoryillik": "brut_kar_marji_sektor_yillik",
    "fiyatkazancorani": "fiyat_kazanc_orani",
    "carioran": "cari_oran",
    "toplamborc": "toplam_borc",
    "ozsermaye": "ozsermaye",
    "netborc": "net_borc",
    "favok": "favok",
}

EDGE_ROWS = [
    {"code": "ZERO_DEN", "net_kar_buyume": 40, "favok": 0, "net_borc": 5, "fiyat_kazanc_orani": 10},
    {"code": "NEG_DEN", "net_kar_buyume": 20, "favok": -5, "net_borc": 5, "fiyat_kazanc_orani": -3, "ozsermaye": -4, "toplam_borc": 9},
    {"code": "EMPTY"},
    {"code": "SMALL", "net_kar_buyume": 0.5, "satis_buyume": -0.5, "cari_oran": 1.5, "fiyat_kazanc_orani": 1e-3},
]

FORMULAS = [
    "NetKarBuyume() > 10",
    "NetKarBuyume() > UFE(12) + 15 and NetKarBuyume() < UFE(12) + 50",
    "netkarbuyume() >= 40 VE favok() != 0",
    "NetKarBuyume() > 100 veya CariOran() >= 1.5",
    "not NetKarBuyume() > 10",
    "degil (NetKarBuyume() > 10 or CariOran() > 2)",
    "NetBorc() / FAVOK() < 2",
    "ToplamBorc() / Ozsermaye() < 0.35",
    "-FiyatKazancOrani() > -20",
    "2 + 3 * 4 == 14",
    "(2 + 3) * 4 == 20",
    "10 / 4 == 2.5",
    "1e3 == 1000",
    "NetKarBuyume() <> 40",
    "// yorum\nNetKarBuyume() > 10 # sonda yorum\nand CariOran() > 1",
    "NetKarBuyume() > 10 or FAVOK() > 0",
    "NetKarBuyume() > 10 and FAVOK() > 0",
    (ROOT / "filtreler" / "PeterLynch.filter").read_text(encoding="utf-8"),
]


def load_rows() -> list[dict]:
    rows = []
    with (ROOT / "veri" / "demo_veri.csv").open(encoding="utf-8") as file:
        for raw in csv.DictReader(file):
            row = {"code": raw["kod"]}
            for key, value in raw.items():
                if key != "kod":
                    row[key] = filtre.sayiya_cevir(value)
            rows.append(row)
    return rows + EDGE_ROWS


def as_status(results: list) -> str:
    if any(result is False for result in results):
        return "failed"
    return "unknown" if any(result is None for result in results) else "passed"


def main() -> None:
    rows = load_rows()
    macro = {"ufe12": 30.0, "tufe12": 35.0}
    cases = []
    for source in FORMULAS:
        ast = filtre.Parser(source).parse()
        conditions = filtre.kosullar(ast)
        expected = {}
        for row in rows:
            columns = {}
            values = {}
            for short, key in FIELD_KEYS.items():
                columns[short] = short
                values[short] = row.get(key)
            environment = filtre.Ortam(columns, macro)
            environment.satir = values
            results = [filtre.degerlendir(condition, environment) for condition in conditions]
            expected[row["code"]] = {"status": as_status(results), "conditions": results}
        cases.append({"source": source, "expected": expected})

    golden = {"macro": {"ufe_12": 30.0, "tufe_12": 35.0}, "rows": rows, "cases": cases}
    target = Path(__file__).with_name("golden.json")
    target.write_text(json.dumps(golden, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(cases)} formül, {len(rows)} satır -> {target}")


if __name__ == "__main__":
    main()
