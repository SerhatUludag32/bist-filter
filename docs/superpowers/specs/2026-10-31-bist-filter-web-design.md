# BIST Filter Web — Tasarım

Tarih: 2026-10-31 · Durum: mimari kullanıcı tarafından onaylandı, ayrıntılar canlı veriyle güncellendi

## Amaç

Tek bir finans uzmanının kullanacağı, kapalı ve ücretsiz bir web sitesi. Üç işi var:

1. Tüm BIST şirketlerinin çekilen verisini göstermek ki veri elle kontrol edilebilsin (`borsapy` hatalı olabilir).
2. Tek bir hissenin tüm detayını göstermek.
3. Girilen formülle tüm hisseleri filtreleyip değerleriyle listelemek.

Ticari değil, para alınmıyor. Veri kaynağının "kişisel ve eğitim amaçlı" koşulu geçerli; site herkese açılmaz.

## Kapsam dışı (ilk sürüm)

Backtest, kullanıcı yönetim ekranı, şifreli giriş, gerçek zamanlı fiyat, bildirimler.

## Mimari

```text
GitHub Actions, özel depo (iş günleri 19:00 TSİ)
  → pipeline/ (Python 3.13 + borsapy==0.11.0)
  → Supabase Postgres
  ← Next.js (Vercel Hobby) ← giriş yapmış kullanıcı
```

Formül tarayıcıda değerlendirilir: site aktif `stocks` LEFT JOIN `metrics` satırlarını (`inputs` hariç) bir kez çeker, sonuçlar yazarken güncellenir. Tablosu olmayan hisse de listede kalır, metrikleri boş olduğu için formülde "belirsiz" olur ve "tablo yok" rozeti alır.

### Pipeline birimleri

| Birim | Girdi → Çıktı | Not |
|---|---|---|
| `universe.py` | → `[{code, name, price, market_cap, borsapy_pe}]` | `Screener` + `price` 0…10⁶, `market_cap` 0…10⁹ (mn TL), `pe` −10⁶…10⁶, `required=False`. Min/max boşsa kaynak hata veriyor. Bugün 617 hisse. `market_cap` TL'ye çevrilerek saklanır. |
| `statements.py` | `code` → `{group, income, balance, cashflow}` | Kendi 4'lü dönem grupları, konumsal birleştirme (aşağıya bak). |
| `sectors.py` | → `{code: sector}` | En dar BIST alt endeksi. |
| `metrics.py` | tablolar + piyasa + sektör → metrikler, `inputs`, `flags` | Saf fonksiyonlar, ağ yok. |
| `macro.py` | → `{ufe_12, tufe_12, as_of}` | `bp.Inflation()`. |
| `store.py` | sonuç ↔ Supabase | PostgREST toplu upsert, mevcut fiyat ve aktif hisse okuma, service-role. |
| `run.py` | hepsini sırayla çalıştırır | `snapshots`, eşikler, tekrar deneme, hız sınırı ve günlük fiyat ekleme burada. |
| `backfill_prices.py` | → `prices` | 1 yıllık geçmişi bir kez doldurur, elle çalıştırılır. |

### Web birimleri

| Birim | Görev |
|---|---|
| `lib/formula` | `parse(src) → AST \| hata`; `evaluate(ast, row, macro) → {status, conditions[], warnings[]}`. Ağ ve React bağımlılığı yok. |
| `lib/data` | Supabase okuma sorguları. |
| `app/*` | Sayfalar. |

## Mali tablo çekme kuralları (canlı testle bulundu)

- `borsapy`'nin `last_n > 4` yolu kullanılamaz: grupları etikete göre birleştirdiği için aynı adlı satırlar çoğalır (BIMAS "Finansal Borçlar" 2 yerine 8 satır) ve satır sırası bozulur.
- Bu yüzden iç `_fetch_financial_table` çağrılır, 4'lü gruplar **satır sırasıyla** birleştirilir. Özel API olduğu için sürüm sabitlenir ve "BIMAS'ta iki Finansal Borçlar satırı" testi bunu korur.
- Her istekte tam 4 dönem gönderilir; `UFRS` daha azında boş dönüyor.
- Dönem listesi tamamlanmış son çeyrekten başlar. Kütüphanenin takvimi 3. çeyrek bilançolarını Aralık'a kadar istemiyor. Yayınlanmamış dönemde tüm değerler boş veya 0 gelir ve o dönem atılır. Bugün 104 şirketin 3. çeyreği böyle yakalanıyor.
- 12 çeyrek çekilir: tablolar kümülatif olduğu için önceki TTM, 2 yıl öncenin aynı dönemine ihtiyaç duyar.
- Grup sırası: `XI_29`, `UFRS_K` (konsolide), `UFRS` (solo). Şirketlerin açıkladığı rakam konsoliddir (GARAN 9 ay: konsolide 96,62 mr, solo 97,19 mr). Konsolide tablo solodan 2 çeyrek veya daha eskiyse terk edilmiş sayılır, solo kullanılır (AKGRT). `XI_29` dışındaki grup `is_financial = true`. İkisinde de yoksa hisse "tablo yok" sayılır, hata sayılmaz. Bazı aracı kurumlar böyle (ISFIN).

## Veri modeli

- `snapshots(id, started_at, finished_at, status, stock_count, no_statement_count, error_count, log)`
- `stocks(code PK, name, sector, is_financial, financial_group, price, market_cap, borsapy_pe, active, updated_at, statements_updated_at)`
- `statements(code, kind[income|balance|cashflow], periods text[], rows jsonb, PK(code, kind))` — `rows`: kaynaktaki sırayla `[{label, indent, values[]}]`.
- `metrics(code PK, net_kar_buyume, satis_buyume, ozsermaye_karlilik_sektor_yillik, brut_kar_marji_sektor_yillik, fiyat_kazanc_orani, cari_oran, toplam_borc, ozsermaye, net_borc, favok, roe, brut_marj, latest_period, inputs jsonb, flags text[], updated_at)`
- `macro(key PK, value, as_of)`
- `prices(code PK, points jsonb)` — `[[tarih, kapanış]]`, son 1 yıl.
- `saved_filters(id, name, source, updated_at)` — Peter Lynch migration ile yüklenir.

`inputs` biçimi: `{metrik: {formula: "metin", terms: [{label, period, value}]}}`.

`flags` değerleri: `eski_veri`, `eski_bilanco`, `fk_sapma`, `eksik_donem`, `sektor_yok`, `negatif_ozsermaye`, `negatif_favok`.

## Metrik kuralları

**TTM (kümülatif tablodan):** dönem Q4 ise o değer; değilse `önceki yıl Q4 + bu dönem − önceki yılın aynı dönemi`. Önceki TTM aynı hesabın bir yıl gerisidir. Gereken dönemlerden biri yoksa sonuç boş ve `eksik_donem`. Takvim yılı dışı hesap dönemi olan şirketler bu kurala uymayabilir; ilk çalışmada `eksik_donem` listesinden kontrol edilir.

| Metrik | Kural | Boş kaldığı durum |
|---|---|---|
| Net kâr büyüme | TTM / önceki TTM − 1, puan | önceki TTM ≤ 0 |
| Satış büyüme | aynı | önceki TTM ≤ 0, finansal şirket |
| F/K | piyasa değeri / TTM ana ortaklık net kârı (negatif olabilir) | kâr = 0 |
| ROE | TTM ana ortaklık kârı / (bu yıl + geçen yılın aynı dönemi özkaynağı) ÷ 2. Geçen yıl yoksa son özkaynak. Kaynakla medyan fark %0,02. | son özkaynak veya ortalama ≤ 0 |
| Brüt marj | TTM brüt kâr / TTM satış | satış ≤ 0, finansal şirket |
| Sektör farkı | şirket − sektör medyanı | sektörde 5'ten az dolu değer |
| Cari oran | Dönen Varlıklar / Kısa Vadeli Yükümlülükler | payda ≤ 0, finansal şirket |
| Toplam borç | kısa + uzun vadeli Finansal Borçlar (bölüme göre) | finansal şirket, bilanço yok |
| Özsermaye | Ana Ortaklığa Ait Özkaynaklar | bulunamazsa |
| Net borç | toplam borç − Nakit ve Nakit Benzerleri | finansal şirket, bilanço yok |
| FAVÖK | TTM `Net Faaliyet Kar/Zararı` + TTM `Amortisman & İtfa Payları`. Kaynağın FD/FAVÖK'üyle medyan fark %0,25. | kalemlerden biri yoksa |

Veri yoksa 0 yazılmaz. Bilanço tablosu sabit şablondur ve kaynağın tüm dönemlerde 0 bildirdiği satırlar saklanmaz; bu yüzden bilanço o dönem için varsa saklanmamış borç veya nakit satırı veri eksikliği değil, kaynağın 0 bildirimi sayılır ve borçsuz şirket "belirsiz" olmaz. Bilanço yoksa bu metrikler boş kalır. Net kâr ana ortaklık payıdır. Büyüme, ROE, brüt marj ve sektör farkı puandır (62 = %62). `fk_sapma`: `borsapy_pe > 0` ve `|bizim − borsapy| / borsapy > %10`. `eski_bilanco`: son dönem, en yaygın son dönemden 2 çeyrek veya daha eskiyse.

**Enflasyon muhasebesi (açık nokta):** Kaynak her dönemi yayınlandığı haliyle veriyor gibi görünüyor. Bu doğruysa büyüme yaklaşık nominaldir ve `UFE(12)` ile karşılaştırmak mantıklıdır, ama TTM farklı satın alma güçlerini karıştırır. Tablolar elle doğrulanır, sonuç sitede not olarak gösterilir ve finans uzmanına sorulur.

**Finansal şirketler (`UFRS_K` / `UFRS`):** Etiketleri farklıdır ve nakit akışı gelmez. Bankada net kâr `23.1 Grubun Karı/Zararı`, özkaynak `XVI. ÖZKAYNAKLAR − 16.5 Azınlık Payları`. Sigortada net kâr `N- Dönem Net Karı veya Zararı`, özkaynak `Özsermaye Toplamı − G-Azınlık Payları`. Yalnızca net kâr büyüme, F/K, ROE, ROE sektör farkı ve özsermaye hesaplanır; diğerleri boş kalır, formülde "belirsiz" olur. Etiket bulunamazsa o metrik boş kalır.

## Sektör

Öncelik sırası (dardan genişe): `XBANK, XSGRT, XFINK, XGMYO, XAKUR, XHOLD, XELKT, XILTM, XTRZM, XULAS, XSPOR, XBLSM, XGIDA, XKAGT, XTEKS, XTAST, XMANA, XMESY, XKMYA, XINSA, XTCRT, XUSIN, XUHIZ, XUMAL, XUTEK`. Hisse listede ilk geçtiği endekse atanır, böylece eşitlik olmaz. Hiçbirinde yoksa `Diğer`: medyan hesaplanmaz, `sektor_yok`. Endekslerden biri alınamazsa çalışma başarısız sayılır, çünkü hisseler sessizce geniş sektöre kayar ve medyanlar bozulur.

## Çalışma akışı ve hatalar

1. Başta `snapshots` satırı `status = running` ile açılır. Tüm veri belleğe çekilir: 3 eş zamanlı istek, hisse arası 0,2 sn, 3 tekrar.
2. Eşik kontrolü: `universe < 400`, tablosu gelen hisse `< 300`, istek hatası oranı `> %20` veya eksik sektör endeksi varsa `snapshots.status = failed` yapılır ve **başka hiçbir şey yazılmaz**.
3. Eşik geçilirse sırayla `macro`, `stocks`, `statements`, `prices`, `metrics` yazılır, en son `snapshots` satırı `success` olur. Tek kullanıcı ve akşam çalışması olduğu için kısa geçiş anı kabul edilir. İş yarıda ölürse satır `running` kalır, site bunu "güncelleme tamamlanmadı" diye gösterir.
4. Tek hisse hatası işi durdurmaz: eski satırları kalır, `eski_veri` alır, o çalışmanın sektör medyanına girmez.
5. Listede artık olmayan hisse `active = false` olur, listelerde gösterilmez.
6. Site son başarılı güncellemeyi gösterir; 4 günden eskiyse uyarır (hafta sonu yanlış alarm vermesin).

**Fiyat geçmişi:** `bp.download` hisse başına ~2 sn sürüyor (617 hisse ~20 dk). `backfill_prices.py` bir kez çalıştırılır; sonra `run.py` her gün Screener kapanışını ekler, aynı gün tekrar çalışırsa o günün değeri değişir, 1 yıldan eskisi silinir. Geçmişi olmayan hisse bugünden başlar.

## Formül dili

Dilbilgisi `filtre.py` ile aynıdır: `and/or/not`, `ve/veya/degil`, aritmetik, karşılaştırma, yorumlar, sıfıra bölme ve eksik veri için üç değerli mantık, Türkçe karakter katlama. Bilinçli farklar:

- Tip kuralı: `and/or/not` işlenenleri ve üst seviye sonuç mantıksal, aritmetik ve karşılaştırma işlenenleri sayısal olmalı. `a`, `5 or 0`, `not 5`, `(a>1)+1` gibi formüller `filtre.py`'de sessizce çalışır; sitede anlaşılır hata verir.
- Makro değer yoksa çökmez, koşul "belirsiz" olur.
- Bilinmeyen fonksiyon yazarken hata olarak gösterilir.

Fonksiyonlar: `NetKarBuyume, SatisBuyume, OzsermayeKarlilikSektorYillik, BrutKarMarjiSektorYillik, FiyatKazancOrani, CariOran, ToplamBorc, Ozsermaye, NetBorc, FAVOK, Fiyat, PiyasaDegeri, UFE(12), TUFE(12)`.

Bölme paydası negatifse sonuç değişmez, `warnings`'e eklenir ve satırda uyarı rozeti çıkar. Peter Lynch formülü olduğu gibi kalır.

Uyumluluk: `filtre.py` import edilerek üretilen sonuçlar `web/lib/formula/golden.json` olarak depoya girer, TS testleri bunu okur. Bilinçli farklar testte ayrı işaretlenir.

## Sayfalar

- **`/giris`** — mail + 6 haneli kod.
- **`/hisseler`** — tüm şirketler: arama, sektör, değer aralığı, kolon seçimi (tüm metrikler + fiyat, piyasa değeri), sıralama, CSV. `flags` rozet olur. Varsayılan kolonlar: kod, ad, sektör, fiyat, piyasa değeri, F/K, büyümeler, uyarı.
- **`/hisse/[kod]`** — özet, 1 yıllık fiyat grafiği, gelir tablosu, bilanço, nakit akışı (8 dönem, **kaynaktaki kümülatif haliyle**, resmi tabloyla karşılaştırılabilsin diye), metrikler ve `inputs`'tan "nasıl hesaplandı".
- **`/tarama`** — otomatik tamamlamalı formül alanı, kayıtlı filtreler (ekle, adlandır, sil), geçti/elendi/belirsiz sekmeleri. Formülde kullanılan metrikler kolon olur; elenende takılan, belirsizde eksik koşul görünür. CSV.

CSV: UTF-8 BOM, `;` ayırıcı, virgüllü ondalık (Türkçe Excel uyumlu).

## Erişim

Whitelist = Supabase kullanıcı listesi. Herkese açık kayıt kapalı, `shouldCreateUser: false`, mail şablonu 6 haneli kodu (`{{ .Token }}`) gönderecek şekilde değiştirilir; izinli mail Supabase panelinden eklenir, ikinci bir liste tutulmaz. Tüm tablolarda RLS: `authenticated` okur, `saved_filters`'a tam erişir; diğer tablolara yalnızca service-role yazar. Next `proxy` girişsiz isteği `/giris`'e yönlendirir. Service-role anahtarı yalnızca GitHub Actions secret'ıdır. `/giris`, listede olmayan mailde de aynı mesajı gösterir.

## Test

- `metrics.py`: elle hesaplanmış örnekler; TTM, Q4, eksik dönem, negatif payda, BIMAS satır çoğalma regresyonu.
- `lib/formula`: birim + golden testler.
- Canlı doğrulama: en az 5 büyük hisse ve 1 banka resmi tablolarla karşılaştırılır.
- Arayüz: gerçek tarayıcıda giriş, tablo, detay, tarama; masaüstü ve mobil.

## Tasarım dili

Sade, güven veren analist aracı: yoğun ama ferah tablolar, tabular rakamlar, az renk; kırmızı/yeşil yalnızca anlam taşıdığında. Açık tema varsayılan, koyu tema var, mobilde çalışır. Next.js App Router, Tailwind v4, Geist, Phosphor ikonları. Tablo: kendi sıralama ve filtre mantığı + `@tanstack/react-virtual`.

## Uygulama sırası

1. **Pipeline + risk kapısı:** tam çalışma, GitHub Actions'tan erişim testi. Engellenirse iş kullanıcının Mac'inde zamanlanır.
2. Supabase şeması, RLS, giriş, `/hisseler`, `/hisse/[kod]`.
3. Formül motoru, golden testler, `/tarama`.
4. Tasarım cilası, Vercel yayını, Actions zamanlaması.

## Kalan riskler

1. GitHub Actions IP'lerinden kaynak erişimi (Faz 1'de denenir).
2. Çalışma süresi: özel depoda ayda 2.000 dakika.
3. Supabase hazır mail limiti; yetmezse ücretsiz SMTP.
4. Günlük işin Supabase'in 7 günlük durdurmasını önleyip önlemediği.
5. Özel API (`_fetch_financial_table`): sürüm sabit, test korumalı.
