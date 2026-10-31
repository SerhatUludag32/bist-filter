import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlagBadge } from "@/components/FlagBadges";
import { MetricList } from "@/components/MetricList";
import { PriceChart } from "@/components/PriceChart";
import { StatementTabs } from "@/components/StatementTabs";
import { getStockDetail } from "@/lib/data";
import { formatDateTime, formatMoney, formatPeriod, formatPrice, formatRatio } from "@/lib/format";
import { FLAG_INFO, rowFlags } from "@/lib/types";

type Props = { params: Promise<{ kod: string }> };

export async function generateMetadata({ params }: Props) {
  const { kod } = await params;
  return { title: `${kod.toLocaleUpperCase("tr-TR")} | BIST Filter` };
}

export default async function StockPage({ params }: Props) {
  const { kod } = await params;
  const detail = await getStockDetail(kod.toLocaleUpperCase("en-US"));
  if (!detail) notFound();
  const { row, inputs, statements, prices } = detail;
  const flags = rowFlags(row);

  return (
    <main className="h-full overflow-auto">
      <div className="mx-auto grid max-w-[1560px] grid-cols-[minmax(0,1fr)] gap-6 px-4 py-5 sm:px-6">
        <Link href="/hisseler" className="inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
          <ArrowLeft size={14} /> Hisseler
        </Link>

        <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-3 text-2xl font-semibold tracking-tight">
              {row.code}
              <span className="text-base font-normal tracking-normal text-ink-2">{row.name}</span>
            </h1>
            <p className="mt-1 text-ink-2">
              {row.sector ?? "Sektör yok"}. Son bilanço {formatPeriod(row.latest_period)}. Güncelleme {formatDateTime(row.updated_at)}.
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {[
              ["Fiyat", formatPrice(row.price)],
              ["Piyasa değeri", formatMoney(row.market_cap)],
              ["F/K", formatRatio(row.fiyat_kazanc_orani)],
              ["Kaynak F/K", formatRatio(row.borsapy_pe)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-ink-3">{label}</dt>
                <dd className="num mt-0.5 !text-lg">{value}</dd>
              </div>
            ))}
          </dl>
        </header>

        {flags.length > 0 && (
          <ul className="grid gap-1.5">
            {flags.map((flag) => (
              <li key={flag} className="flex flex-wrap items-center gap-2">
                <FlagBadge flag={flag} />
                <span className="text-ink-2">{FLAG_INFO[flag]?.detail}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
            <section aria-labelledby="fiyat-baslik" className="rounded-[6px] border border-line bg-surface p-4">
              <h2 id="fiyat-baslik" className="font-semibold">Fiyat, son 1 yıl (TL)</h2>
              <PriceChart points={prices} />
            </section>
            <StatementTabs statements={statements} />
          </div>
          <section aria-labelledby="metrik-baslik" className="rounded-[6px] border border-line bg-surface">
            <h2 id="metrik-baslik" className="px-4 pt-4 font-semibold">Metrikler</h2>
            <p className="px-4 pb-2 pt-0.5 text-ink-2">Hesabı görmek için bir satırı açın.</p>
            <MetricList row={row} inputs={inputs} />
          </section>
        </div>
      </div>
    </main>
  );
}
