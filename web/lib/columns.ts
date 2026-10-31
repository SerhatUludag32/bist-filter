import { formatMoney, formatPeriod, formatPoints, formatPrice, formatRatio } from "./format";
import type { StockRow } from "./types";

export type NumericKey = {
  [K in keyof StockRow]: StockRow[K] extends number | null ? K : never;
}[keyof StockRow];

export type MetricColumn = {
  key: NumericKey;
  label: string;
  /** Aralık filtresinin ipucu. */
  unit: string;
  /** Kullanıcının girdiği aralığı veri birimine çeviren çarpan. */
  scale: number;
  format: (value: number | null | undefined) => string;
  signed?: boolean;
  defaultVisible: boolean;
};

export const METRIC_COLUMNS: MetricColumn[] = [
  { key: "price", label: "Fiyat", unit: "TL", scale: 1, format: formatPrice, defaultVisible: true },
  { key: "market_cap", label: "Piyasa değeri", unit: "mn TL", scale: 1e6, format: formatMoney, defaultVisible: true },
  { key: "fiyat_kazanc_orani", label: "F/K", unit: "kat", scale: 1, format: formatRatio, defaultVisible: true },
  { key: "net_kar_buyume", label: "Net kâr büyüme", unit: "%", scale: 1, format: formatPoints, signed: true, defaultVisible: true },
  { key: "satis_buyume", label: "Satış büyüme", unit: "%", scale: 1, format: formatPoints, signed: true, defaultVisible: true },
  { key: "roe", label: "ROE", unit: "%", scale: 1, format: formatPoints, defaultVisible: true },
  { key: "ozsermaye_karlilik_sektor_yillik", label: "ROE sektör farkı", unit: "puan", scale: 1, format: formatPoints, signed: true, defaultVisible: false },
  { key: "brut_marj", label: "Brüt marj", unit: "%", scale: 1, format: formatPoints, defaultVisible: true },
  { key: "brut_kar_marji_sektor_yillik", label: "Marj sektör farkı", unit: "puan", scale: 1, format: formatPoints, signed: true, defaultVisible: false },
  { key: "cari_oran", label: "Cari oran", unit: "kat", scale: 1, format: formatRatio, defaultVisible: true },
  { key: "toplam_borc", label: "Toplam borç", unit: "mn TL", scale: 1e6, format: formatMoney, defaultVisible: false },
  { key: "net_borc", label: "Net borç", unit: "mn TL", scale: 1e6, format: formatMoney, defaultVisible: true },
  { key: "ozsermaye", label: "Özsermaye", unit: "mn TL", scale: 1e6, format: formatMoney, defaultVisible: false },
  { key: "favok", label: "FAVÖK", unit: "mn TL", scale: 1e6, format: formatMoney, defaultVisible: true },
];

export const COLUMN_BY_KEY = new Map<string, MetricColumn>(METRIC_COLUMNS.map((column) => [column.key, column]));

export { formatPeriod };
