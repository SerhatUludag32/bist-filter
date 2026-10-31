export type StockRow = {
  code: string;
  name: string;
  sector: string | null;
  is_financial: boolean | null;
  financial_group: string | null;
  price: number | null;
  market_cap: number | null;
  borsapy_pe: number | null;
  updated_at: string;
  statements_updated_at: string | null;
  latest_period: string | null;
  net_kar_buyume: number | null;
  satis_buyume: number | null;
  ozsermaye_karlilik_sektor_yillik: number | null;
  brut_kar_marji_sektor_yillik: number | null;
  fiyat_kazanc_orani: number | null;
  cari_oran: number | null;
  toplam_borc: number | null;
  ozsermaye: number | null;
  net_borc: number | null;
  favok: number | null;
  roe: number | null;
  brut_marj: number | null;
  flags: string[];
};

export type Macro = { key: string; value: number; as_of: string };

export type Snapshot = {
  id: number;
  started_at: string;
  finished_at: string | null;
  status: "running" | "success" | "failed";
  stock_count: number | null;
  no_statement_count: number | null;
  error_count: number | null;
};

export type StatementKind = "income" | "balance" | "cashflow";

export type StatementRow = { label: string; indent: number; values: Array<number | null> };

export type StatementTable = { kind: StatementKind; periods: string[]; rows: StatementRow[] };

export type MetricTerm = { label: string; period: string | null; value: number | null };

export type MetricInput = { formula: string; terms: MetricTerm[] };

export type SavedFilter = { id: number; name: string; source: string; updated_at: string };

export const FLAG_INFO: Record<string, { label: string; detail: string; tone: "warning" | "neutral" }> = {
  eski_veri: { label: "Eski veri", detail: "Son güncellemede tablolar alınamadı, önceki veri gösteriliyor.", tone: "warning" },
  eski_bilanco: { label: "Eski bilanço", detail: "Son bilanço, çoğu şirketten en az iki çeyrek geride.", tone: "warning" },
  fk_sapma: { label: "F/K farkı", detail: "Hesaplanan F/K, kaynağın F/K değerinden %10'dan fazla ayrışıyor.", tone: "warning" },
  eksik_donem: { label: "Eksik dönem", detail: "Kaynakta gereken dönemlerden biri yok, büyüme hesaplanamadı.", tone: "neutral" },
  sektor_yok: { label: "Sektör yok", detail: "Hisse hiçbir BIST sektör endeksinde değil, sektör farkı hesaplanmadı.", tone: "neutral" },
  negatif_ozsermaye: { label: "Negatif özsermaye", detail: "Özsermaye sıfır veya altında. Borç/özsermaye oranı yanıltıcı olur.", tone: "warning" },
  negatif_favok: { label: "Negatif FAVÖK", detail: "FAVÖK sıfır veya altında. Net borç/FAVÖK oranı yanıltıcı olur.", tone: "warning" },
  tablo_yok: { label: "Tablo yok", detail: "Bu şirketin mali tablosu veri kaynağında bulunamadı.", tone: "neutral" },
};

export function rowFlags(row: StockRow): string[] {
  return row.financial_group ? row.flags : ["tablo_yok", ...row.flags];
}
