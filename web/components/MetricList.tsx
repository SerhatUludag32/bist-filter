import { COLUMN_BY_KEY, METRIC_COLUMNS } from "@/lib/columns";
import { formatMoney, formatPeriod } from "@/lib/format";
import type { MetricInput, StockRow } from "@/lib/types";

const SKIPPED = new Set(["price", "market_cap"]);

const EMPTY_REASON: Record<string, string> = {
  net_kar_buyume: "Hesaplanmadı: önceki 12 ay kâr sıfır veya zarar, ya da dönem eksik.",
  satis_buyume: "Hesaplanmadı: finansal şirket, önceki 12 ay satış sıfır, ya da dönem eksik.",
  fiyat_kazanc_orani: "Hesaplanmadı: son 12 ay kâr sıfır veya dönem eksik.",
  roe: "Hesaplanmadı: özsermaye sıfır veya altında, ya da dönem eksik.",
  brut_marj: "Hesaplanmadı: finansal şirket veya satış yok.",
  cari_oran: "Hesaplanmadı: finansal şirket veya bilanço yok.",
  toplam_borc: "Hesaplanmadı: finansal şirket veya bilanço yok.",
  net_borc: "Hesaplanmadı: finansal şirket veya bilanço yok.",
  favok: "Hesaplanmadı: finansal şirket, amortisman kalemi yok, ya da dönem eksik.",
  ozsermaye: "Hesaplanmadı: özkaynak kalemi bulunamadı.",
  ozsermaye_karlilik_sektor_yillik: "Hesaplanmadı: ROE yok, ya da sektörde 5'ten az şirket var.",
  brut_kar_marji_sektor_yillik: "Hesaplanmadı: brüt marj yok, ya da sektörde 5'ten az şirket var.",
};

function termValue(value: number | null): string {
  if (value === null) return "-";
  return Math.abs(value) >= 1e6 ? formatMoney(value) : new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value);
}

export function MetricList({ row, inputs }: { row: StockRow; inputs: Record<string, MetricInput> }) {
  return (
    <ul>
      {METRIC_COLUMNS.filter((column) => !SKIPPED.has(column.key)).map((column) => {
        const value = row[column.key];
        const input = inputs[column.key];
        return (
          <li key={column.key} className="border-t border-line">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                <span>{COLUMN_BY_KEY.get(column.key)?.label}</span>
                <span className={`num ${value == null ? "text-ink-3" : ""}`}>
                  {column.format(value)}
                  {value != null && column.unit !== "mn TL" && <span className="ml-1 text-ink-3">{column.unit}</span>}
                </span>
              </summary>
              <div className="bg-bg px-4 py-2.5">
                {value == null && <p className="mb-1.5 text-ink-2">{EMPTY_REASON[column.key]}</p>}
                {input ? (
                  <>
                    <p className="text-ink-2">{input.formula}</p>
                    {input.terms.length > 0 && (
                      <table className="mt-1.5 w-full">
                        <tbody>
                          {input.terms.map((term, index) => (
                            <tr key={index} className={term.label.startsWith("=") ? "font-medium [&>td]:pb-2" : ""}>
                              <td className={`py-0.5 pr-2 ${term.label.startsWith("=") ? "text-ink" : "text-ink-2"}`}>{term.label}</td>
                              <td className="num whitespace-nowrap py-0.5 pr-3 text-ink-3">{term.period ? formatPeriod(term.period) : ""}</td>
                              <td className="num whitespace-nowrap py-0.5 text-right">{termValue(term.value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                ) : (
                  value != null && <p className="text-ink-2">Bu metrik için hesap dökümü yok.</p>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
