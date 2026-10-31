# Canlı veri nereden gelir? (araştırma + test sonuçları, 18 Eylül 2026)

## Sonuç: ücretsiz yol çalışıyor, test ettim

**borsapy** kütüphanesi bu filtrenin ihtiyaç duyduğu verinin **tamamını** veriyor.
Kurup gerçek hisseyle denedim (FROTO):

| Test | Sonuç |
|---|---|
| `get_income_stmt(quarterly=True, last_n=8)` | ✅ 43 satır × 8 çeyrek (2024Q3 → 2026Q2) |
| `get_balance_sheet(quarterly=True)` | ✅ 70 satır; "Dönen Varlıklar", "Kısa Vadeli Yükümlülükler", "Finansal Borçlar", "Nakit ve Nakit Benzerleri", "Ana Ortaklığa Ait Özkaynaklar" hepsi var |
| `info["sector"]`, `info["trailingPE"]`, `info["marketCap"]` | ✅ `İMALAT`, `8.2`, `271.779.800.000` |
| `Inflation().ufe()` | ✅ 152 aylık seri, 2014'ten bugüne, `YearlyInflation` kolonu = tam `UFE(12)` |
| `screen_stocks()` | ✅ **607 BIST hissesinin tamamı** tek çağrıda |
| `Screener()` + pe/roe/market_cap/ev_ebitda | ✅ 494 hisse × 4 metrik tek çağrıda |
| `Index("XU100").components` | ✅ 100 bileşen |

- Kurulum: `pip install borsapy` (Python 3.13 kullan — 3.14'te pandas tekerleği yok, kaynaktan derlemeye çalışıp takılıyor)
- Maliyet: **0 TL**, API anahtarı gerekmiyor
- Veri kaynakları: İş Yatırım (mali tablolar + tarama), TradingView (fiyat, ~15 dk gecikmeli), TCMB/EVDS (enflasyon), KAP
- Kod lisansı Apache 2.0, **ama** README açıkça diyor: veri "yalnızca kişisel kullanım ve eğitim amaçlı"; ticari kullanım için Borsa İstanbul'dan lisans alman gerekiyor.

### İki pürüz
1. `Screener()` kolon adları `criteria_8`, `criteria_28` gibi geliyor — hangi kriterin hangi
   numara olduğunu bir kere eşleştirip sabitlemek gerekiyor.
2. `info["sector"]` çok kaba: FROTO için sadece "İMALAT". Sektör medyanı bunun üzerinden
   hesaplanırsa "sektör" 200 şirket olur ve 3-4 numaralı koşullar anlamsızlaşır. Daha ince
   sektör kırılımı için KAP sektör kodları ya da BIST alt endeksleri (XUSIN, XBANK, XGIDA...)
   kullanılmalı.

## Alternatif ücretsiz kaynak
**isyatirimhisse** (urazakgul) — `fetch_stock_data`, `fetch_index_data`, `fetch_financials`.
MIT, anahtar gerekmez, doğrudan İş Yatırım sitesinden çeker. Geliştiricisi uyarıyor: aşırı
istek atmak IP engeline yol açabilir, veriyi lokale kaydet. borsapy zaten aynı kaynağı
kullanıyor, o yüzden yedek olarak düşün.

## Ücretli seçenekler ve fiyatları

| Sağlayıcı | Fiyat | BIST temel veri? | Not |
|---|---|---|---|
| **Fintables** | Lite ~2.100 TL/yıl, Pro ~4.200 TL/yıl (forum kaynaklı, doğrulanamadı) | Evet, platform içinde | **API sadece Kurumsal pakette**, fiyatı "teklif üzerine". Fiyat sayfası bota 403 veriyor, kendin bakman lazım. |
| **Twelve Data** | Grow planı, ~$29/ay'dan başlıyor | Evet — XIST listeli, fundamentals (bilanço/gelir tablosu) dahil, **EOD gecikmeli** | Uluslararası, dokümanı düzgün. En mantıklı ücretli seçenek. |
| **EODHD** | All-World €19,99/ay · Fundamentals €59,99/ay | **Doğrulanamadı** | Demo token 403 verdi, desteklenen borsa listesinde Türkiye'yi göremedim. Satın almadan önce sor. |
| **NosyAPI** | Ücretsiz 50 kredi + aylık 50 | Sadece **fiyat**, bilanço yok | Bu filtreye yetmez |
| **Borsa İstanbul resmi** | Lisans bedeli, dağıtıcı üzerinden | Gerçek zamanlı + tarihsel | Ticari/gerçek zamanlı kullanım için tek yasal yol |

## Benim önerim
Kişisel kullanım için **borsapy**. Ücretsiz, veri setinin tamamını veriyor, test ettim,
çalışıyor. Ticari bir şeye dönüşürse Twelve Data + BIST lisansı konuşulur.

---

## Sektör problemi — ölçülmüş kanıt (18 Eylül 2026)

`info["sector"]` değerini 14 hisse için çektim. `industry` alanı `sector` ile **birebir aynı**,
yani daha ince bir kırılım yok:

| Hisse | Gerçek işi | borsapy `sector` |
|---|---|---|
| FROTO | otomotiv | İMALAT |
| EREGL | demir-çelik | İMALAT |
| TUPRS | petrol rafinerisi | İMALAT |
| SASA | petrokimya | İMALAT |
| VESTL | beyaz eşya / TV | İMALAT |
| GARAN | **banka** | MALİ KURULUŞLAR |
| SISE | **cam üreticisi** | MALİ KURULUŞLAR |
| KCHOL | holding | MALİ KURULUŞLAR |
| TAVHL | **havalimanı işletmecisi** | MALİ KURULUŞLAR |

İki ayrı sorun var:
1. **Çok kaba:** rafineri (brüt marj ~%5) ile beyaz eşya aynı kovada. "Sektör medyanının
   üstünde brüt marj" koşulu bu kovada anlamsız.
2. **Kısmen yanlış:** cam üreticisi ve havalimanı işletmecisi "mali kuruluş" sayılıyor.
   Şişecam'ın ROE'sini banka medyanıyla karşılaştırmak saçma.

### Çözüm: BIST sektör alt endeksleri (test edildi, çalışıyor)

```
XBANK  → 12 bileşen   (bankalar)
XTEKS  → 19 bileşen   (tekstil)
XMESY  → 44 bileşen   (metal eşya, makine)
XGIDA  → 48 bileşen   (gıda, içecek)
XKMYA  → 50 bileşen   (kimya, petrol, plastik)
XUSIN  → 249 bileşen  (şemsiye "sanayi" endeksi)
```

`bp.Index("XKMYA").components` çalışıyor. Yapılacak: dar endekslerden hisse→sektör haritası
kur, şemsiye endeksleri (XUSIN gibi) sadece yedek olarak kullan. Bir hisse birden fazla
endekste olabiliyor (ACSEL hem XUSIN hem XKMYA) — en dar olanı seç.
