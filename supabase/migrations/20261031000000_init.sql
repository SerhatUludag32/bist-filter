-- BIST Filter şeması. Okuma: oturum açmış kullanıcı. Yazma: yalnızca service-role
-- (saved_filters hariç).

create table public.snapshots (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz,
  status text not null check (status in ('running', 'success', 'failed')),
  stock_count integer,
  no_statement_count integer,
  error_count integer,
  log jsonb
);

create table public.stocks (
  code text primary key,
  name text not null,
  sector text,
  is_financial boolean,
  financial_group text,
  price double precision,
  market_cap double precision,
  borsapy_pe double precision,
  active boolean not null default true,
  updated_at timestamptz not null,
  statements_updated_at timestamptz
);

create table public.statements (
  code text not null references public.stocks (code) on delete cascade,
  kind text not null check (kind in ('income', 'balance', 'cashflow')),
  periods text[] not null,
  rows jsonb not null,
  primary key (code, kind)
);

create table public.metrics (
  code text primary key references public.stocks (code) on delete cascade,
  latest_period text,
  net_kar_buyume double precision,
  satis_buyume double precision,
  ozsermaye_karlilik_sektor_yillik double precision,
  brut_kar_marji_sektor_yillik double precision,
  fiyat_kazanc_orani double precision,
  cari_oran double precision,
  toplam_borc double precision,
  ozsermaye double precision,
  net_borc double precision,
  favok double precision,
  roe double precision,
  brut_marj double precision,
  inputs jsonb not null default '{}',
  flags text[] not null default '{}',
  updated_at timestamptz not null
);

create table public.macro (
  key text primary key,
  value double precision not null,
  as_of date not null
);

create table public.prices (
  code text primary key references public.stocks (code) on delete cascade,
  points jsonb not null default '[]'
);

create table public.saved_filters (
  id bigint generated always as identity primary key,
  name text not null unique check (length(trim(name)) > 0),
  source text not null,
  updated_at timestamptz not null default now()
);

-- Tarama ve liste için hafif satır: ağır `inputs` alanı yok.
create view public.stock_rows with (security_invoker = true) as
select
  s.code, s.name, s.sector, s.is_financial, s.financial_group, s.price, s.market_cap, s.borsapy_pe,
  s.updated_at, s.statements_updated_at,
  m.latest_period, m.net_kar_buyume, m.satis_buyume, m.ozsermaye_karlilik_sektor_yillik,
  m.brut_kar_marji_sektor_yillik, m.fiyat_kazanc_orani, m.cari_oran, m.toplam_borc, m.ozsermaye,
  m.net_borc, m.favok, m.roe, m.brut_marj, coalesce(m.flags, '{}') as flags
from public.stocks s
left join public.metrics m on m.code = s.code
where s.active;

-- Tablosu bu çalışmada alınamayan hisselerin eski metriklerini işaretler.
create function public.mark_stale(stock_codes text[]) returns void
language sql
set search_path = ''
as $$
  update public.metrics
  set flags = array_append(array_remove(flags, 'eski_veri'), 'eski_veri')
  where code = any (stock_codes);
$$;
revoke execute on function public.mark_stale(text[]) from public, anon, authenticated;
grant execute on function public.mark_stale(text[]) to service_role;

do $$
declare
  t text;
begin
  foreach t in array array['snapshots', 'stocks', 'statements', 'metrics', 'macro', 'prices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "giris_yapan_okur" on public.%I for select to authenticated using (true)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

alter table public.saved_filters enable row level security;
create policy "giris_yapan_yonetir" on public.saved_filters
  for all to authenticated using (true) with check (true);
revoke all on public.saved_filters from anon;
grant select, insert, update, delete on public.saved_filters to authenticated;
grant all on public.saved_filters to service_role;

revoke all on public.stock_rows from anon, authenticated;
grant select on public.stock_rows to authenticated, service_role;

insert into public.saved_filters (name, source) values ('Peter Lynch', $filter$// PETER LYNCH, QPS filtresi
// Reel kâr büyümesi: enflasyonun 15 puan üstü, ama %50 üstü sürdürülemez
NetKarBuyume() > UFE(12) + 15
and NetKarBuyume() < UFE(12) + 50

// Satış teyidi: kâr büyümesi muhasebesel mi, gerçek mi
and SatisBuyume() > UFE(12)

// Sektöre göre kalite
and OzsermayeKarlilikSektorYillik() > 0
and BrutKarMarjiSektorYillik() > 0

// Ucuzluk
and FiyatKazancOrani() > 0
and FiyatKazancOrani() < 20

// PEG < 1: reel büyümeye göre, Lynch'in çekirdek kuralı
and FiyatKazancOrani() / (NetKarBuyume() - UFE(12)) < 1

// Bilanço
and CariOran() > 1.5
and ToplamBorc() / Ozsermaye() < 0.35
and NetBorc() / FAVOK() < 2
$filter$);
