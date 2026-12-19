# Veri kaynakları

Araştırma ve canlı test notları (Eylül 2026). Sayılar test tarihindeki değerlerdir.

## Seçilen kaynak: borsapy

[borsapy](https://pypi.org/project/borsapy/) filtrenin ihtiyaç duyduğu verinin tamamını veriyor. Gerçek bir hisseyle (FROTO) yapılan testler:

| Çağrı | Sonuç |
|---|---|
| `get_income_stmt(quarterly=True, last_n=8)` | 43 satır × 8 çeyrek (2024Q3 → 2026Q2) |
| `get_balance_sheet(quarterly=True)` | 70 satır; Dönen Varlıklar, Kısa Vadeli Yükümlülükler, Finansal Borçlar, Nakit ve Nakit Benzerleri, Ana Ortaklığa Ait Özkaynaklar mevcut |
| `info["sector"]`, `info["trailingPE"]`, `info["marketCap"]` | `İMALAT`, `8.2`, `271.779.800.000` |
| `Inflation().ufe()` | 2014'ten bugüne 152 aylık seri; `YearlyInflation` kolonu doğrudan `UFE(12)` |
| `screen_stocks()` | 607 BIST hissesinin tamamı tek çağrıda |
| `Screener()` + pe/roe/market_cap/ev_ebitda | 494 hisse × 4 metrik tek çağrıda |
| `Index("XU100").components` | 100 bileşen |

- **Kurulum:** Python 3.13 kullanılmalı. 3.14 için pandas tekerleği olmadığından kurulum kaynaktan derlemeye çalışıp takılıyor.
- **Maliyet:** Ücretsiz, API anahtarı gerekmiyor.
- **Alt kaynaklar:** İş Yatırım (mali tablolar ve tarama), TradingView (fiyat, yaklaşık 15 dakika gecikmeli), TCMB/EVDS (enflasyon), KAP.
- **Koşullar:** Kod Apache 2.0 lisanslı. Veri yalnızca kişisel kullanım ve eğitim amaçlıdır; ticari kullanım için Borsa İstanbul'dan lisans gerekir.

Mali tablo çekerken karşılaşılan sorunlar ve çözümleri [`tasarim.md`](tasarim.md) içindeki "Mali tablo çekme kuralları" bölümünde.

## Alternatifler

- **[isyatirimhisse](https://pypi.org/project/isyatirimhisse/):** MIT lisanslı, anahtar gerektirmiyor, doğrudan İş Yatırım'dan çekiyor. Aynı kaynağı kullandığı için yedek olarak değerlendirilebilir. Çok sık istek IP engeline yol açabilir.
- **Ücretli sağlayıcılar:** Twelve Data (BIST temel verisi var, gün sonu gecikmeli) ve Fintables (API yalnızca kurumsal pakette) incelendi. Ticari kullanım için tek yasal yol Borsa İstanbul lisansıdır.

## Sektör sınıflandırması

borsapy'nin `info["sector"]` alanı bu filtre için yetersiz. `industry` alanı da aynı değeri veriyor, daha ince bir kırılım yok:

| Hisse | Faaliyet alanı | `sector` |
|---|---|---|
| FROTO | otomotiv | İMALAT |
| EREGL | demir-çelik | İMALAT |
| TUPRS | petrol rafinerisi | İMALAT |
| SASA | petrokimya | İMALAT |
| VESTL | beyaz eşya, TV | İMALAT |
| GARAN | banka | MALİ KURULUŞLAR |
| SISE | cam | MALİ KURULUŞLAR |
| KCHOL | holding | MALİ KURULUŞLAR |
| TAVHL | havalimanı işletmeciliği | MALİ KURULUŞLAR |

İki sorun var:

1. **Çok geniş:** Brüt marjı %5 civarındaki rafineri ile beyaz eşya üreticisi aynı grupta. "Sektör medyanının üstünde brüt marj" koşulu bu grupta anlamını yitiriyor.
2. **Kısmen yanlış:** Cam üreticisi ve havalimanı işletmecisi "mali kuruluş" sayılıyor, ROE'leri banka medyanıyla karşılaştırılıyor.

### Çözüm: BIST sektör alt endeksleri

```text
XBANK  → 12 bileşen   (bankalar)
XTEKS  → 19 bileşen   (tekstil)
XMESY  → 44 bileşen   (metal eşya, makine)
XGIDA  → 48 bileşen   (gıda, içecek)
XKMYA  → 50 bileşen   (kimya, petrol, plastik)
XUSIN  → 249 bileşen  (genel sanayi endeksi)
```

`bp.Index("XKMYA").components` ile bileşenler alınabiliyor. Dar endekslerden hisse→sektör eşlemesi kuruluyor, XUSIN gibi geniş endeksler yalnızca yedek olarak kullanılıyor. Bir hisse birden fazla endekste olabildiği için (ACSEL hem XUSIN hem XKMYA) en dar olan seçiliyor. Kullanılan öncelik sırası [`tasarim.md`](tasarim.md) içindeki "Sektör" bölümünde.
