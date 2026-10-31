# BIST Filter

Tek kullanıcılı, kapalı BIST veri ve formül tarama sitesi. Tasarım: `docs/superpowers/specs/2026-10-31-bist-filter-web-design.md`.

```text
pipeline/   Python veri işi (borsapy → Supabase)
web/        Next.js sitesi
supabase/   Şema ve yerel yapılandırma
filtre.py   Referans formül motoru (web motoru bununla test edilir)
```

## Yerelde çalıştırma

Docker gerekir.

```bash
npx supabase start
npx supabase status -o env        # API_URL, ANON_KEY, SERVICE_ROLE_KEY

# web/.env.local: NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY
cd web && npm install && npm run dev

cd pipeline
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ../.venv/bin/python -m bist_pipeline.run
```

Giriş kodları yerelde `http://127.0.0.1:54324` adresindeki Mailpit'e düşer.

## Testler

```bash
cd pipeline && ../.venv/bin/python -m pytest
cd web && npm test && npm run typecheck
.venv/bin/python web/lib/formula/make_golden.py   # filtre.py değişirse golden verisini yeniler
```

## Yayına alma

1. **Supabase:** ücretsiz proje aç. `npx supabase link --project-ref <ref>` ve `npx supabase db push`.
   - Authentication > Sign In / Providers: **Email açık**, **Allow new users to sign up kapalı**.
   - Authentication > Emails > Magic Link şablonunu `supabase/templates/magic_link.html` içeriğiyle değiştir. Bu yapılmazsa mail kod yerine bağlantı gönderir.
   - Authentication > Users > Add user: izinli maili ekle. Whitelist budur.
2. **GitHub:** özel depoya gönder. Actions secret'ları: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
   - "Günlük veri" işini `dry_run` işaretli elle çalıştırıp kaynak erişimini doğrula.
   - Sonra işareti kaldırıp bir kez çalıştır, ardından "Fiyat geçmişini doldur" işini bir kez çalıştır.
3. **Vercel:** depoyu içe aktar, Root Directory `web`. Ortam değişkenleri: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

GitHub sunucuları veri kaynağına erişemezse veri işi kendi bilgisayarında zamanlanmış görev olarak çalıştırılır.

## Sitedeki Güncelle düğmesi

Düğme GitHub'daki "Günlük veri" işini tetikler, yaklaşık 8 dakika sürer ve son başlangıçtan sonra 15 dakika beklenir. Vercel'de `GITHUB_DISPATCH_TOKEN` gerekir: yalnızca bu depoya, yalnızca **Actions: Read and write** yetkili fine-grained GitHub anahtarı. Süresi dolunca düğme hata verir, yenisi Vercel'e yazılır.

## Whitelist değişikliği

Supabase panelinde Authentication > Users. Eklenen mail girebilir, silinen giremez.
