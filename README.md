# BIST Filter

Borsa İstanbul şirketlerinin mali tablolarını her iş günü çeken, temel analiz metriklerini hesaplayan ve küçük bir formül diliyle hisse taraması yapan web uygulaması.

*A web app that pulls Borsa Istanbul financial statements every business day, computes fundamental metrics and screens stocks with a small formula language.*

```text
NetKarBuyume() > UFE(12) + 15
and SatisBuyume() > UFE(12)
and FiyatKazancOrani() > 0 and FiyatKazancOrani() < 20
and NetBorc() / FAVOK() < 2
```

## Özellikler

- **Veri:** 600'ü aşkın BIST hissesi için gelir tablosu, bilanço ve nakit akışı (son 12 çeyrek), 1 yıllık fiyat geçmişi, ÜFE ve TÜFE.
- **Metrikler:** TTM net kâr ve satış büyümesi, F/K, ROE, brüt marj, FAVÖK, net borç, cari oran ve sektör medyanına göre fark. Banka ve sigorta şirketleri için ayrı kurallar uygulanır.
- **Şeffaflık:** Her metrik için hangi tablo kaleminden, hangi dönemle hesaplandığını gösteren döküm. Tablolar kaynaktaki haliyle gösterilir, resmi tablolarla karşılaştırılabilir.
- **Formül dili:** `and/or/not` (ya da `ve/veya/degil`), aritmetik ve karşılaştırma. Eksik veri ve sıfıra bölme durumunda sonuç "belirsiz" olur, yanlış eleme yapılmaz.
- **Tarama:** Yazarken güncellenen sonuçlar; geçti, elendi ve belirsiz sekmeleri. Her hisse için hangi koşula takıldığı görünür. Kayıtlı filtreler.
- **Dışa aktarma:** Türkçe Excel ile uyumlu CSV.
- **Erişim:** Mail ve tek kullanımlık kodla giriş, yalnızca davet edilen kullanıcılar.

## Mimari

```text
GitHub Actions (iş günleri 19:00 TSİ)
  → pipeline/   Python 3.13, borsapy
  → Supabase Postgres (RLS)
  ← web/        Next.js, Vercel
```

Veri işi tüm hisseleri belleğe çeker, eşik kontrollerinden geçerse tek seferde yazar. Kaynak eksik ya da hatalı döndüğünde eski veri korunur ve site son başarılı güncellemeyi gösterir. Formül tarayıcıda değerlendirilir.

Ayrıntılı tasarım ve metrik kuralları: [`docs/tasarim.md`](docs/tasarim.md).

## Teknolojiler

| Katman | |
|---|---|
| Veri işi | Python 3.13, [borsapy](https://pypi.org/project/borsapy/), httpx, pytest |
| Veritabanı ve giriş | Supabase (Postgres, Auth, RLS) |
| Web | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, TanStack Virtual, Vitest |
| Altyapı | GitHub Actions, Vercel |

## Depo yapısı

```text
pipeline/   Veri işi: mali tablo çekme, metrik hesabı, Supabase'e yazma
web/        Next.js uygulaması ve formül motoru (web/lib/formula)
supabase/   Şema, RLS kuralları ve giriş maili şablonu
filtre.py   Referans formül motoru (komut satırı); web motoru bununla karşılaştırılarak test edilir
filtreler/  Örnek filtre (Peter Lynch)
docs/       Tasarım, metrik tanımları ve veri kaynağı notları
```

## Yerelde çalıştırma

Docker gerekir.

```bash
npx supabase start
npx supabase status -o env        # API_URL, ANON_KEY, SERVICE_ROLE_KEY

# web/.env.local: NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY
cd web && npm install && npm run dev

cd pipeline
python3.13 -m venv ../.venv && ../.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ../.venv/bin/python -m bist_pipeline.run
```

Giriş kodları yerelde `http://127.0.0.1:54324` adresindeki Mailpit'e düşer.

Formül motoru komut satırından da çalışır:

```bash
python3 filtre.py filtreler/PeterLynch.filter veri/demo_veri.csv --ufe 30 --explain
```

## Testler

```bash
cd pipeline && ../.venv/bin/python -m pytest
cd web && npm test && npm run typecheck
.venv/bin/python web/lib/formula/make_golden.py   # filtre.py değişirse golden verisini yeniler
```

## Yayına alma

1. **Supabase:** Ücretsiz bir proje aç, `npx supabase link --project-ref <ref>` ve `npx supabase db push` çalıştır.
   - Authentication > Sign In / Providers: **Email açık**, **Allow new users to sign up kapalı**.
   - Authentication > Emails > Magic Link şablonunu `supabase/templates/magic_link.html` içeriğiyle değiştir. Bu yapılmazsa mail kod yerine bağlantı gönderir.
   - Authentication > Users > Add user: giriş izni verilecek maili ekle. İzin listesi budur, ayrı bir liste tutulmaz.
2. **GitHub:** Actions secret'ları olarak `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` ekle.
   - "Günlük veri" işini `dry_run` işaretli olarak elle çalıştırıp kaynak erişimini doğrula.
   - Sonra işareti kaldırıp bir kez çalıştır, ardından "Fiyat geçmişini doldur" işini bir kez çalıştır.
3. **Vercel:** Depoyu içe aktar, Root Directory `web`. Ortam değişkenleri: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Sitedeki Güncelle düğmesi

Düğme GitHub'daki "Günlük veri" işini tetikler. İş yaklaşık 8 dakika sürer, son başlangıçtan sonra 15 dakika beklenir. Vercel'de `GITHUB_DISPATCH_TOKEN` gerekir: yalnızca bu depoya erişen, yalnızca **Actions: Read and write** yetkisi olan fine-grained bir GitHub anahtarı. Anahtarın süresi dolunca düğme hata verir, yenisi Vercel'e yazılır.

## Veri ve kullanım

Veri borsapy aracılığıyla İş Yatırım, TradingView ve TCMB kaynaklarından alınır. Kaynak koşulları gereği veri yalnızca kişisel ve eğitim amaçlı kullanılabilir; bu proje ticari değildir ve veri depoda yer almaz. Uygulama yatırım tavsiyesi vermez.

`pipeline/vendor/` altındaki [tradingview-screener](https://pypi.org/project/tradingview-screener/) 3.2.2 paketi MIT lisanslıdır. Paket PyPI'dan kaldırıldığı için borsapy kurulabilsin diye depoda tutulur.
