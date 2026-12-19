# Metrikler ve gereken veri

İki seviye var: (A) filtrenin doğrudan kullandığı **11 hesaplanmış metrik**, (B) bu metrikleri
üretmek için gereken **ham bilanço ve gelir tablosu kalemleri**. Veri kaynağı hazır oranlar
veriyorsa (A) yeterli; ham mali tablo veriyorsa (A), (B)'den hesaplanır.

Kesin hesap kuralları [`tasarim.md`](tasarim.md) içindeki "Metrik kuralları" bölümünde.

---

## A) Filtrenin kullandığı 11 alan (CSV kolonu)

| # | CSV kolonu | Formüldeki karşılığı | Birim | Tanım |
|---|---|---|---|---|
| 1 | `net_kar_buyume` | `NetKarBuyume()` | puan (62 = %62) | Son 12 ay net kâr / önceki 12 ay net kâr − 1 |
| 2 | `satis_buyume` | `SatisBuyume()` | puan | Son 12 ay hasılat / önceki 12 ay hasılat − 1 |
| 3 | `ozsermaye_karlilik_sektor_yillik` | `OzsermayeKarlilikSektorYillik()` | puan (fark) | Şirket ROE − sektör ROE medyanı |
| 4 | `brut_kar_marji_sektor_yillik` | `BrutKarMarjiSektorYillik()` | puan (fark) | Şirket brüt marj − sektör brüt marj medyanı |
| 5 | `fiyat_kazanc_orani` | `FiyatKazancOrani()` | kat | Piyasa değeri / son 12 ay net kâr |
| 6 | `cari_oran` | `CariOran()` | kat | Dönen varlıklar / kısa vadeli yükümlülükler |
| 7 | `toplam_borc` | `ToplamBorc()` | TL | Kısa + uzun vadeli finansal borçlar |
| 8 | `ozsermaye` | `Ozsermaye()` | TL | Ana ortaklığa ait özkaynaklar |
| 9 | `net_borc` | `NetBorc()` | TL | Toplam finansal borç − nakit ve nakit benzerleri |
| 10 | `favok` | `FAVOK()` | TL | Son 12 ay FAVÖK (EBITDA) |
| 11 | `ufe_12` *(veya `--ufe 30`)* | `UFE(12)` | puan | ÜFE yıllık değişim — **tüm tarama için tek değer** |

3 ve 4 numaralı alanlar sektör medyanından fark olarak yorumlanır: `> 0` sektör medyanının
üstünde demektir. Bu alanlar mutlak değer (örneğin sektör bazlı yıllık ROE) olarak tanımlansaydı
`> 0` koşulu neredeyse hiçbir hisseyi elemezdi.

## B) Ham mali tablodan üretmek için gereken kalemler

**Gelir tablosu — son 8 çeyrek (kümülatifse çeyreğe ayrıştırılmış):**
- Hasılat / Satış Gelirleri
- Satışların Maliyeti *(brüt kâr için)*
- Esas Faaliyet Kârı
- Amortisman ve İtfa Payları *(FAVÖK = esas faaliyet kârı + amortisman)*
- Net Dönem Kârı — **ana ortaklık payı**

**Bilanço — son çeyrek (ortalama özsermaye kullanılacaksa 5 çeyrek):**
- Dönen Varlıklar
- Kısa Vadeli Yükümlülükler
- Kısa Vadeli Finansal Borçlar + Uzun Vadeli Finansal Borçlar
- Nakit ve Nakit Benzerleri (+ kısa vadeli finansal yatırımlar)
- Ana Ortaklığa Ait Özkaynaklar

**Piyasa verisi (günlük):**
- Kapanış fiyatı ve ödenmiş sermaye / hisse sayısı → piyasa değeri (F/K için)

**Makro (TÜİK):**
- ÜFE yıllık % değişim — aylık seri

**Sektör eşleştirmesi:**
- Her hissenin sektör kodu + o sektördeki tüm şirketlerin ROE ve brüt marjı
  *(medyanı hesaplayabilmek için sektörün tamamı gerekiyor, tek şirket yetmez)*

---

## Kaç yıllık veri gerekiyor?

| Amaç | Gereken geçmiş | Neden |
|---|---|---|
| **Bugünü tarama** | **2 yıl = 8 çeyrek** | Büyüme oranları "son 12 ay vs önceki 12 ay" olduğu için iki tam yıl şart. 8. çeyrek eksikse büyüme hesaplanamaz. |
| Ortalama özsermayeli ROE | +1 çeyrek (toplam 5 çeyrek bilanço) | Dönem başı/sonu özsermaye ortalaması |
| ÜFE | 13 aylık endeks | 12 aylık değişim için |
| **2016–2026 backtest** | **12 yıl (2014 başından)** | 10 yıl test + 2 yıl "ısınma" penceresi, yoksa 2016'nın ilk taraması yapılamaz |

**Backtest için kritik iki nokta:**

1. **Yayın tarihi zorunlu.** Bilançoların KAP'a hangi gün düştüğü bilinmelidir. 2016 Q1
   bilançosu Mayıs'ta yayınlanır; Nisan'da o veriyle tarama yapmak geleceği görmek demektir
   (look-ahead bias) ve backtest gerçekte olduğundan iyi görünür.
2. **O günkü fiyat.** F/K'yı bugünün fiyatıyla değil, taramanın yapıldığı tarihteki fiyatla
   hesaplamak gerekir. Ayrıca sermaye artırımı/bölünme düzeltmesi ve **borsadan çıkmış
   şirketler** (survivorship bias) de listede olmalı.

Yalnızca "şu an hangi hisseler geçiyor" sorusu için bunların hiçbiri
gerekmez — tek bir güncel snapshot (11 kolon × ~500 hisse) yeter.
