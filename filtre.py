#!/usr/bin/env python3
"""
filtre.py - .filter dosyalarindaki tarama formullerini bir veri setine uygular.

Ekran goruntusundeki formul dili (NetKarBuyume() > UFE(12) + 15 and ...) icin
kucuk bir yorumlayici: tokenizer + recursive-descent parser + uc degerli
(True/False/BELIRSIZ) mantik ile calisan degerlendirici.

Kullanim:
    python3 filtre.py filtreler/PeterLynch.filter veri/demo_veri.csv --ufe 30
    python3 filtre.py filtreler/PeterLynch.filter veri.csv --ufe 30 --explain
    python3 filtre.py filtreler/PeterLynch.filter --check
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys

# ---------------------------------------------------------------------------
# Isim normalizasyonu
# ---------------------------------------------------------------------------

_TR_FOLD = str.maketrans(
    {
        "ç": "c", "Ç": "C", "ğ": "g", "Ğ": "G", "ı": "i", "İ": "I",
        "ö": "o", "Ö": "O", "ş": "s", "Ş": "S", "ü": "u", "Ü": "U",
        "â": "a", "Â": "A", "î": "i", "Î": "I", "û": "u", "Û": "U",
        "é": "e", "É": "E",
    }
)


def norm(name: str) -> str:
    """Basligi/fonksiyon adini karsilastirilabilir hale getirir.

    'Özsermaye', 'oz_sermaye', 'OZSERMAYE' -> 'ozsermaye'
    """
    return re.sub(r"[^0-9a-z]", "", name.translate(_TR_FOLD).lower())


# ---------------------------------------------------------------------------
# Veri sozlugu: formuldeki fonksiyon -> veri kolonu
# ---------------------------------------------------------------------------

# key: norm(fonksiyon adi) -> (aciklama, kabul edilen diger basliklar)
SOZLUK: dict[str, tuple[str, list[str]]] = {
    "netkarbuyume": (
        "Yillik net kar buyumesi, PUAN (62 = %62)",
        ["netkarbuyumesi", "netkarartisi", "karbuyume", "netprofitgrowth", "earningsgrowth"],
    ),
    "satisbuyume": (
        "Yillik satis/ciro buyumesi, PUAN",
        ["satisbuyumesi", "cirobuyume", "hasilatbuyume", "revenuegrowth", "salesgrowth"],
    ),
    "fiyatkazancorani": (
        "F/K orani (kat)",
        ["fk", "fkorani", "pe", "peratio", "priceearnings"],
    ),
    "carioran": (
        "Cari oran (kat)",
        ["currentratio"],
    ),
    "toplamborc": (
        "Toplam finansal borc (para birimi)",
        ["toplamborclar", "toplamyukumlulukler", "totaldebt", "toplamfinansalborc"],
    ),
    "ozsermaye": (
        "Ozsermaye / ozkaynaklar (para birimi)",
        ["ozkaynak", "ozkaynaklar", "equity", "totalequity"],
    ),
    "netborc": (
        "Net borc (para birimi)",
        ["netdebt", "netfinansalborc"],
    ),
    "favok": (
        "FAVOK / EBITDA (para birimi)",
        ["ebitda", "favokson12", "ebitdattm"],
    ),
    "ozsermayekarliliksektoryillik": (
        "Ozsermaye karliligi - sektor bazli yillik (>0 = sektor ustu)",
        ["roesektoryillik", "roevssektor", "roesectordiff", "ozkaynakkarliligisektor"],
    ),
    "brutkarmarjisektoryillik": (
        "Brut kar marji - sektor bazli yillik (>0 = sektor ustu)",
        ["brutmarjsektoryillik", "brutkarmarjisektor", "grossmarginvssector"],
    ),
    # parametre tipi (argumanli) fonksiyonlar
    "ufe12": ("UFE 12 aylik degisim, PUAN (--ufe ile de verilebilir)", ["ufe", "ufeyillik", "ppi12"]),
    "tufe12": ("TUFE 12 aylik degisim, PUAN", ["tufe", "tufeyillik", "cpi12"]),
}


def adaylar(key: str) -> list[str]:
    """Bir anahtar icin kabul edilebilir tum normalize isimler."""
    aciklama = SOZLUK.get(key)
    return [key] + (aciklama[1] if aciklama else [])


# ---------------------------------------------------------------------------
# Tokenizer
# ---------------------------------------------------------------------------

class FiltreHatasi(Exception):
    pass


TOKEN_RE = re.compile(
    r"""(?P<ws>\s+)
      | (?P<comment>//[^\n]*|\#[^\n]*)
      | (?P<number>\d+(?:[.]\d+)?(?:[eE][+-]?\d+)?)
      | (?P<ident>[^\W\d]\w*)
      | (?P<op><=|>=|==|!=|<>|<|>|[+\-*/(),])
    """,
    re.VERBOSE | re.UNICODE,
)

KW_AND = {"and", "ve", "&&"}
KW_OR = {"or", "veya", "||"}
KW_NOT = {"not", "degil"}
CMP_OPS = {"<", ">", "<=", ">=", "==", "!=", "<>"}


class Tok:
    __slots__ = ("kind", "text", "pos", "end")

    def __init__(self, kind, text, pos, end):
        self.kind, self.text, self.pos, self.end = kind, text, pos, end

    def __repr__(self):
        return f"Tok({self.kind},{self.text!r})"


def tokenize(src: str) -> list[Tok]:
    toks: list[Tok] = []
    i, n = 0, len(src)
    while i < n:
        m = TOKEN_RE.match(src, i)
        if not m:
            raise FiltreHatasi(konum_hatasi(src, i, f"anlasilmayan karakter: {src[i]!r}"))
        kind = m.lastgroup
        if kind not in ("ws", "comment"):
            toks.append(Tok(kind, m.group(), m.start(), m.end()))
        i = m.end()
    return toks


def konum_hatasi(src: str, pos: int, mesaj: str) -> str:
    satir = src.count("\n", 0, pos) + 1
    satir_basi = src.rfind("\n", 0, pos) + 1
    kolon = pos - satir_basi + 1
    metin = src[satir_basi : src.find("\n", pos) if src.find("\n", pos) != -1 else len(src)]
    return f"satir {satir}, kolon {kolon}: {mesaj}\n  {metin}\n  {' ' * (kolon - 1)}^"


# ---------------------------------------------------------------------------
# AST
# ---------------------------------------------------------------------------

class Node:
    def __init__(self, span):
        self.span = span


class Num(Node):
    def __init__(self, span, value):
        super().__init__(span)
        self.value = value


class Call(Node):
    def __init__(self, span, name, args):
        super().__init__(span)
        self.name = name
        self.args = args


class Unary(Node):
    def __init__(self, span, op, operand):
        super().__init__(span)
        self.op = op
        self.operand = operand


class Binary(Node):
    def __init__(self, span, op, left, right):
        super().__init__(span)
        self.op, self.left, self.right = op, left, right


class Compare(Node):
    def __init__(self, span, op, left, right):
        super().__init__(span)
        self.op, self.left, self.right = op, left, right


class BoolOp(Node):
    def __init__(self, span, op, operands):
        super().__init__(span)
        self.op, self.operands = op, operands


class Not(Node):
    def __init__(self, span, operand):
        super().__init__(span)
        self.operand = operand


# ---------------------------------------------------------------------------
# Parser
# ---------------------------------------------------------------------------

class Parser:
    def __init__(self, src: str):
        self.src = src
        self.toks = tokenize(src)
        self.i = 0

    # -- yardimcilar
    def peek(self) -> Tok | None:
        return self.toks[self.i] if self.i < len(self.toks) else None

    def ilerle(self) -> Tok:
        t = self.peek()
        if t is None:
            raise FiltreHatasi("formul beklenmedik sekilde bitti")
        self.i += 1
        return t

    def kw(self, kumeler: set[str]) -> bool:
        t = self.peek()
        return t is not None and t.kind == "ident" and norm(t.text) in kumeler

    def op(self, *isaretler: str) -> bool:
        t = self.peek()
        return t is not None and t.kind == "op" and t.text in isaretler

    def hata(self, mesaj: str):
        t = self.peek()
        pos = t.pos if t else len(self.src)
        return FiltreHatasi(konum_hatasi(self.src, pos, mesaj))

    def span(self, bas: int, son: int) -> tuple[int, int]:
        return (bas, son)

    # -- gramer
    def parse(self) -> Node:
        if not self.toks:
            raise FiltreHatasi("filtre dosyasi bos (sadece yorum satirlari var)")
        node = self.veya()
        if self.peek() is not None:
            raise self.hata(f"beklenmeyen ifade: {self.peek().text!r} (eksik 'and' olabilir)")
        return node

    def veya(self) -> Node:
        parcalar = [self.ve()]
        while self.kw(KW_OR):
            self.ilerle()
            parcalar.append(self.ve())
        if len(parcalar) == 1:
            return parcalar[0]
        return BoolOp(self.span(parcalar[0].span[0], parcalar[-1].span[1]), "or", parcalar)

    def ve(self) -> Node:
        parcalar = [self.degil()]
        while self.kw(KW_AND):
            self.ilerle()
            parcalar.append(self.degil())
        if len(parcalar) == 1:
            return parcalar[0]
        return BoolOp(self.span(parcalar[0].span[0], parcalar[-1].span[1]), "and", parcalar)

    def degil(self) -> Node:
        if self.kw(KW_NOT):
            t = self.ilerle()
            ic = self.degil()
            return Not(self.span(t.pos, ic.span[1]), ic)
        return self.karsilastir()

    def karsilastir(self) -> Node:
        sol = self.toplama()
        if self.peek() and self.peek().kind == "op" and self.peek().text in CMP_OPS:
            op = self.ilerle().text
            if op == "<>":
                op = "!="
            sag = self.toplama()
            return Compare(self.span(sol.span[0], sag.span[1]), op, sol, sag)
        return sol

    def toplama(self) -> Node:
        sol = self.carpma()
        while self.op("+", "-"):
            op = self.ilerle().text
            sag = self.carpma()
            sol = Binary(self.span(sol.span[0], sag.span[1]), op, sol, sag)
        return sol

    def carpma(self) -> Node:
        sol = self.tekli()
        while self.op("*", "/"):
            op = self.ilerle().text
            sag = self.tekli()
            sol = Binary(self.span(sol.span[0], sag.span[1]), op, sol, sag)
        return sol

    def tekli(self) -> Node:
        if self.op("-", "+"):
            t = self.ilerle()
            ic = self.tekli()
            return Unary(self.span(t.pos, ic.span[1]), t.text, ic)
        return self.birim()

    def birim(self) -> Node:
        t = self.peek()
        if t is None:
            raise FiltreHatasi("formul beklenmedik sekilde bitti")
        if t.kind == "number":
            self.ilerle()
            return Num(self.span(t.pos, t.end), float(t.text))
        if t.kind == "ident":
            self.ilerle()
            args: list[Node] = []
            son = t.end
            if self.op("("):
                self.ilerle()
                if not self.op(")"):
                    args.append(self.veya())
                    while self.op(","):
                        self.ilerle()
                        args.append(self.veya())
                if not self.op(")"):
                    raise self.hata("')' bekleniyordu")
                son = self.ilerle().end
            return Call(self.span(t.pos, son), t.text, args)
        if self.op("("):
            self.ilerle()
            ic = self.veya()
            if not self.op(")"):
                raise self.hata("')' bekleniyordu")
            self.ilerle()
            return ic
        raise self.hata(f"beklenmeyen simge: {t.text!r}")


# ---------------------------------------------------------------------------
# Gereksinimler (hangi kolonlar / parametreler lazim)
# ---------------------------------------------------------------------------

def sayi_etiketi(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else str(v)


def gereksinimler(node: Node, out: dict[str, dict] | None = None) -> dict[str, dict]:
    """AST'yi tarayip gereken veri anahtarlarini toplar."""
    if out is None:
        out = {}
    if isinstance(node, Call):
        if node.args:
            sabitler = []
            for a in node.args:
                if not isinstance(a, Num):
                    raise FiltreHatasi(
                        f"{node.name}(...) argumani sabit sayi olmali (ornek: UFE(12))"
                    )
                sabitler.append(sayi_etiketi(a.value))
            key = norm(node.name + "_" + "_".join(sabitler))
            out.setdefault(key, {"gosterim": f"{node.name}({','.join(sabitler)})", "param": True})
        else:
            key = norm(node.name)
            out.setdefault(key, {"gosterim": f"{node.name}()", "param": False})
        for a in node.args:
            gereksinimler(a, out)
    elif isinstance(node, (Binary, Compare)):
        gereksinimler(node.left, out)
        gereksinimler(node.right, out)
    elif isinstance(node, Unary):
        gereksinimler(node.operand, out)
    elif isinstance(node, Not):
        gereksinimler(node.operand, out)
    elif isinstance(node, BoolOp):
        for c in node.operands:
            gereksinimler(c, out)
    return out


# ---------------------------------------------------------------------------
# Degerlendirici - uc degerli mantik (True / False / None=belirsiz)
# ---------------------------------------------------------------------------

class Ortam:
    def __init__(self, kolonlar: dict[str, str], parametreler: dict[str, float]):
        self.kolonlar = kolonlar          # veri anahtari -> satirdaki normalize baslik
        self.parametreler = parametreler  # veri anahtari -> sabit deger
        self.satir: dict[str, float | None] = {}

    def deger(self, name: str, argvals: list[float]) -> float | None:
        if argvals:
            key = norm(name + "_" + "_".join(sayi_etiketi(a) for a in argvals))
        else:
            key = norm(name)
        baslik = self.kolonlar.get(key)
        if baslik is not None:
            return self.satir.get(baslik)
        if key in self.parametreler:
            return self.parametreler[key]
        raise FiltreHatasi(f"{name}() icin veri yok (kolon veya parametre bulunamadi)")


def degerlendir(node: Node, ort: Ortam):
    if isinstance(node, Num):
        return node.value

    if isinstance(node, Call):
        argvals = []
        for a in node.args:
            v = degerlendir(a, ort)
            if v is None:
                return None
            argvals.append(float(v))
        return ort.deger(node.name, argvals)

    if isinstance(node, Unary):
        v = degerlendir(node.operand, ort)
        if v is None:
            return None
        return -float(v) if node.op == "-" else float(v)

    if isinstance(node, Binary):
        l = degerlendir(node.left, ort)
        r = degerlendir(node.right, ort)
        if l is None or r is None or isinstance(l, bool) or isinstance(r, bool):
            return None
        l, r = float(l), float(r)
        if node.op == "+":
            return l + r
        if node.op == "-":
            return l - r
        if node.op == "*":
            return l * r
        if node.op == "/":
            return None if r == 0 else l / r
        raise FiltreHatasi(f"bilinmeyen islec: {node.op}")

    if isinstance(node, Compare):
        l = degerlendir(node.left, ort)
        r = degerlendir(node.right, ort)
        if l is None or r is None:
            return None
        l, r = float(l), float(r)
        return {
            "<": l < r, ">": l > r, "<=": l <= r,
            ">=": l >= r, "==": l == r, "!=": l != r,
        }[node.op]

    if isinstance(node, Not):
        v = degerlendir(node.operand, ort)
        return None if v is None else (not v)

    if isinstance(node, BoolOp):
        sonuclar = [degerlendir(c, ort) for c in node.operands]
        if node.op == "and":
            if any(s is False for s in sonuclar):
                return False
            return None if any(s is None for s in sonuclar) else True
        if any(s is True for s in sonuclar):
            return True
        return None if any(s is None for s in sonuclar) else False

    raise FiltreHatasi(f"bilinmeyen dugum: {type(node).__name__}")


def kosullar(node: Node) -> list[Node]:
    """En ust seviyedeki 'and' zincirini ayri kosullara boler (raporlama icin)."""
    if isinstance(node, BoolOp) and node.op == "and":
        return list(node.operands)
    return [node]


# ---------------------------------------------------------------------------
# Veri okuma
# ---------------------------------------------------------------------------

BOS_DEGERLER = {"", "-", "--", "—", "n/a", "na", "nan", "null", "none", "#n/a", "#yok", "yok"}
TICKER_ADAYLARI = ["ticker", "kod", "hisse", "hissekodu", "symbol", "sembol", "borsakodu", "sirket"]


def sayiya_cevir(metin: str, ondalik: str = "auto") -> float | None:
    if metin is None:
        return None
    s = str(metin).strip()
    if s.lower() in BOS_DEGERLER:
        return None
    negatif = s.startswith("(") and s.endswith(")")
    if negatif:
        s = s[1:-1]
    s = s.replace("%", "").replace(" ", "").replace(" ", "")
    s = re.sub(r"(?i)(tl|try|usd|eur|\$|₺|€|x|kat|puan)$", "", s)
    if not s:
        return None

    nokta, virgul = s.rfind("."), s.rfind(",")
    if ondalik == "comma":
        s = s.replace(".", "").replace(",", ".")
    elif ondalik == "dot":
        s = s.replace(",", "")
    else:  # auto: en sondaki ayirici ondalik kabul edilir
        if nokta != -1 and virgul != -1:
            if virgul > nokta:
                s = s.replace(".", "").replace(",", ".")
            else:
                s = s.replace(",", "")
        elif virgul != -1:
            s = s.replace(",", ".")

    try:
        v = float(s)
    except ValueError:
        return None
    return -v if negatif else v


def ayirici_bul(ilk_satir: str) -> str:
    if "\t" in ilk_satir:
        return "\t"
    if ilk_satir.count(";") > ilk_satir.count(","):
        return ";"
    return ","


class VeriSeti:
    def __init__(self, satirlar: list[dict], basliklar: dict[str, str], parametreler: dict[str, float]):
        self.satirlar = satirlar            # [{"_kod": "XYZ", "_deger": {norm_baslik: float|None}}]
        self.basliklar = basliklar          # norm_baslik -> orijinal baslik
        self.parametreler = parametreler


def veri_yukle(yol: str, ondalik: str = "auto") -> VeriSeti:
    with open(yol, "r", encoding="utf-8-sig") as f:
        icerik = f.read()

    parametreler: dict[str, float] = {}

    if yol.lower().endswith(".json") or icerik.lstrip().startswith(("{", "[")):
        veri = json.loads(icerik)
        if isinstance(veri, dict):
            for k, v in veri.items():
                if k in ("rows", "satirlar", "data", "hisseler"):
                    continue
                if isinstance(v, (int, float)):
                    parametreler[norm(k)] = float(v)
            kayitlar = veri.get("rows") or veri.get("satirlar") or veri.get("data") or veri.get("hisseler") or []
        else:
            kayitlar = veri
        ham = [{str(k): r[k] for k in r} for r in kayitlar]
    else:
        ilk = icerik.split("\n", 1)[0]
        okuyucu = csv.DictReader(icerik.splitlines(), delimiter=ayirici_bul(ilk))
        ham = [dict(r) for r in okuyucu]

    if not ham:
        raise FiltreHatasi(f"{yol} icinde satir bulunamadi")

    basliklar = {}
    for b in ham[0].keys():
        if b is None:
            continue
        basliklar.setdefault(norm(b), b)

    kod_basligi = None
    for aday in TICKER_ADAYLARI:
        if aday in basliklar:
            kod_basligi = basliklar[aday]
            break
    if kod_basligi is None:
        kod_basligi = list(ham[0].keys())[0]

    satirlar = []
    for r in ham:
        degerler = {}
        for b, v in r.items():
            if b is None:
                continue
            degerler[norm(b)] = v if isinstance(v, (int, float)) else sayiya_cevir(v, ondalik)
        satirlar.append({"_kod": str(r.get(kod_basligi, "?")).strip(), "_deger": degerler, "_ham": r})

    return VeriSeti(satirlar, basliklar, parametreler)


# ---------------------------------------------------------------------------
# Bicimlendirme
# ---------------------------------------------------------------------------

def fmt(v) -> str:
    if v is None:
        return "—"
    if isinstance(v, bool):
        return "EVET" if v else "HAYIR"
    v = float(v)
    if abs(v) >= 10000:
        return f"{v:,.0f}".replace(",", ".")
    if abs(v) >= 100:
        return f"{v:.1f}"
    return f"{v:.2f}"


def kaynak(src: str, node: Node) -> str:
    return " ".join(src[node.span[0] : node.span[1]].split())


def kosul_aciklamasi(src: str, node: Node, ort: Ortam) -> str:
    metin = kaynak(src, node)
    if isinstance(node, Compare):
        l = degerlendir(node.left, ort)
        r = degerlendir(node.right, ort)
        return f"{metin}   [{fmt(l)} {node.op} {fmt(r)}]"
    return f"{metin}   [{fmt(degerlendir(node, ort))}]"


def tablo_yaz(basliklar: list[str], satirlar: list[list[str]]) -> None:
    if not satirlar:
        return
    genislik = [len(b) for b in basliklar]
    for s in satirlar:
        for i, h in enumerate(s):
            genislik[i] = max(genislik[i], len(h))
    hat = "  ".join(b.ljust(genislik[i]) if i == 0 else b.rjust(genislik[i]) for i, b in enumerate(basliklar))
    print(hat)
    print("-" * len(hat))
    for s in satirlar:
        print("  ".join(h.ljust(genislik[i]) if i == 0 else h.rjust(genislik[i]) for i, h in enumerate(s)))


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(
        description="Bir .filter formulunu hisse veri setine uygular.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    ap.add_argument("filtre", help=".filter dosyasi")
    ap.add_argument("veri", nargs="?", help="CSV / TSV / JSON veri dosyasi")
    ap.add_argument("--ufe", type=float, help="UFE(12) degeri, puan olarak (ornek: --ufe 30)")
    ap.add_argument("--param", action="append", default=[], metavar="AD=DEGER",
                    help="Ek sabit: --param tufe_12=35")
    ap.add_argument("--check", action="store_true", help="Sadece hangi verilerin gerektigini yazar")
    ap.add_argument("--explain", nargs="?", const="*", metavar="KOD",
                    help="Elenen hisselerin hangi kosulda takildigini gosterir")
    ap.add_argument("--all", action="store_true", help="Gecen + elenen + belirsiz, hepsini listeler")
    ap.add_argument("--out", metavar="DOSYA.csv", help="Gecen hisseleri CSV olarak yazar")
    ap.add_argument("--decimal", choices=["auto", "comma", "dot"], default="auto",
                    help="CSV ondalik ayirici (varsayilan: auto)")
    args = ap.parse_args(argv)

    # --- filtreyi parse et
    try:
        with open(args.filtre, "r", encoding="utf-8-sig") as f:
            src = f.read()
    except OSError as e:
        print(f"HATA: filtre dosyasi okunamadi: {e}", file=sys.stderr)
        return 2

    try:
        ast = Parser(src).parse()
        gerekli = gereksinimler(ast)
    except FiltreHatasi as e:
        print(f"FORMUL HATASI: {e}", file=sys.stderr)
        return 2

    kosul_listesi = kosullar(ast)

    # --- parametreler
    parametreler: dict[str, float] = {}
    if args.ufe is not None:
        parametreler["ufe12"] = args.ufe
    for p in args.param:
        if "=" not in p:
            print(f"HATA: --param {p} 'ad=deger' seklinde olmali", file=sys.stderr)
            return 2
        ad, _, deger = p.partition("=")
        v = sayiya_cevir(deger, args.decimal)
        if v is None:
            print(f"HATA: --param {p} degeri sayi degil", file=sys.stderr)
            return 2
        parametreler[norm(ad)] = v

    if args.check or not args.veri:
        print(f"Filtre: {args.filtre}")
        print(f"{len(kosul_listesi)} kosul, {len(gerekli)} farkli veri alani gerekiyor.\n")
        print("Hisse basina gereken kolonlar (CSV basligi olarak):")
        for key, bilgi in gerekli.items():
            if bilgi["param"]:
                continue
            aciklama = SOZLUK.get(key, ("aciklama yok", []))[0]
            print(f"  {key:<32} {bilgi['gosterim']:<34} {aciklama}")
        sabitler = [(k, b) for k, b in gerekli.items() if b["param"]]
        if sabitler:
            print("\nTum tarama icin tek sabit (parametre ya da kolon olarak):")
            for key, bilgi in sabitler:
                aciklama = SOZLUK.get(key, ("aciklama yok", []))[0]
                print(f"  {key:<32} {bilgi['gosterim']:<34} {aciklama}")
        print("\nKosullar:")
        for i, k in enumerate(kosul_listesi, 1):
            print(f"  {i:>2}. {kaynak(src, k)}")
        if not args.veri:
            print("\n(Veri dosyasi verilmedi, tarama yapilmadi.)")
        return 0

    # --- veriyi yukle
    try:
        veri = veri_yukle(args.veri, args.decimal)
    except (OSError, ValueError, FiltreHatasi) as e:
        print(f"HATA: veri okunamadi: {e}", file=sys.stderr)
        return 2

    tum_parametreler = dict(veri.parametreler)
    tum_parametreler.update(parametreler)

    # --- gerekli alanlari cozumle
    kolonlar: dict[str, str] = {}
    eksik: list[str] = []
    for key, bilgi in gerekli.items():
        bulundu = None
        for aday in adaylar(key):
            if aday in veri.basliklar:
                bulundu = aday
                break
        if bulundu is not None:
            kolonlar[key] = bulundu
            continue
        if any(a in tum_parametreler for a in adaylar(key)):
            for a in adaylar(key):
                if a in tum_parametreler:
                    tum_parametreler[key] = tum_parametreler[a]
                    break
            continue
        eksik.append(f"{bilgi['gosterim']}  ->  kolon adi: '{key}'")

    if eksik:
        print("HATA: formulun ihtiyac duydugu veriler veri setinde yok:\n", file=sys.stderr)
        for e in eksik:
            print(f"  eksik: {e}", file=sys.stderr)
        print("\nVeri setindeki basliklar:", file=sys.stderr)
        for k, orj in sorted(veri.basliklar.items()):
            print(f"  {orj}   (normalize: {k})", file=sys.stderr)
        print("\nIpucu: 'python3 filtre.py <filtre> --check' tam listeyi gosterir.", file=sys.stderr)
        return 2

    ort = Ortam(kolonlar, tum_parametreler)

    # --- tara
    gecen, elenen, belirsiz = [], [], []
    for satir in veri.satirlar:
        ort.satir = satir["_deger"]
        durumlar = []
        for k in kosul_listesi:
            try:
                durumlar.append(degerlendir(k, ort))
            except FiltreHatasi as e:
                print(f"HATA ({satir['_kod']}): {e}", file=sys.stderr)
                return 2
        if any(d is False for d in durumlar):
            elenen.append((satir, durumlar))
        elif any(d is None for d in durumlar):
            belirsiz.append((satir, durumlar))
        else:
            gecen.append((satir, durumlar))

    # --- gosterilecek kolonlar (formulun kullandiklari)
    gosterilecek = [(key, kolonlar[key]) for key in gerekli if key in kolonlar]

    print(f"\nFiltre : {args.filtre}")
    print(f"Veri   : {args.veri}  ({len(veri.satirlar)} hisse)")
    sabit_metni = ", ".join(f"{k}={fmt(v)}" for k, v in sorted(tum_parametreler.items())) or "yok"
    print(f"Sabit  : {sabit_metni}")
    print(f"Sonuc  : {len(gecen)} GECTI · {len(elenen)} ELENDI · {len(belirsiz)} BELIRSIZ (eksik veri)\n")

    if gecen:
        print("=== FILTREDEN GECENLER ===")
        basliklar = ["KOD"] + [gerekli[k]["gosterim"].replace("()", "")[:14] for k, _ in gosterilecek]
        satirlar = [
            [s["_kod"]] + [fmt(s["_deger"].get(b)) for _, b in gosterilecek]
            for s, _ in gecen
        ]
        tablo_yaz(basliklar, satirlar)
    else:
        print("=== FILTREDEN GECEN HISSE YOK ===")

    if belirsiz:
        print("\n=== BELIRSIZ (eksik veri yuzunden karar verilemedi) ===")
        for s, durumlar in belirsiz:
            eksik_kosullar = [kaynak(src, k) for k, d in zip(kosul_listesi, durumlar) if d is None]
            print(f"  {s['_kod']}: {'; '.join(eksik_kosullar)}")

    if args.all or args.explain:
        hedef = args.explain if args.explain and args.explain != "*" else None
        print("\n=== ELENENLER ===")
        for s, durumlar in elenen:
            if hedef and norm(s["_kod"]) != norm(hedef):
                continue
            takilan = [(k, d) for k, d in zip(kosul_listesi, durumlar) if d is False]
            print(f"\n  {s['_kod']} — {len(takilan)} kosulda takildi:")
            ort.satir = s["_deger"]
            for k, _ in takilan:
                print(f"    x {kosul_aciklamasi(src, k, ort)}")

    if args.out and gecen:
        alanlar = list(gecen[0][0]["_ham"].keys())
        with open(args.out, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=alanlar)
            w.writeheader()
            for s, _ in gecen:
                w.writerow(s["_ham"])
        print(f"\n{len(gecen)} hisse {args.out} dosyasina yazildi.")

    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
