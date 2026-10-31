"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPrice } from "@/lib/format";

const MIN_POINTS = 2;

const shortDate = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type TooltipProps = { active?: boolean; payload?: Array<{ payload: { date: string; close: number } }> };

function ChartTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-[6px] border border-line-strong bg-surface px-2.5 py-1.5 shadow-[0_4px_12px_rgb(20_25_35/0.14)]">
      <div className="text-ink-2">{longDate.format(new Date(point.date))}</div>
      <div className="num mt-0.5 font-medium">{formatPrice(point.close)} TL</div>
    </div>
  );
}

export function PriceChart({ points }: { points: Array<[string, number]> }) {
  if (points.length < MIN_POINTS) {
    return <p className="flex h-64 items-center justify-center text-ink-2">Fiyat geçmişi henüz oluşmadı. Her gün bir kapanış eklenir.</p>;
  }
  const data = points.map(([date, close]) => ({ date, close }));
  return (
    <div className="mt-3 h-64" role="img" aria-label={`Son kapanış ${formatPrice(data.at(-1)!.close)} TL`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="date"
            minTickGap={56}
            tickLine={false}
            axisLine={{ stroke: "var(--border-strong)" }}
            tick={{ fill: "var(--text-3)", fontSize: 12 }}
            tickFormatter={(value: string) => shortDate.format(new Date(value))}
          />
          <YAxis
            orientation="right"
            width={62}
            domain={["auto", "auto"]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--text-3)", fontSize: 12 }}
            tickFormatter={(value: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value)}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          <Line
            type="linear"
            dataKey="close"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
