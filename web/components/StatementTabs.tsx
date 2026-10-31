"use client";

import { useState } from "react";
import { formatPeriod, formatStatement } from "@/lib/format";
import type { StatementKind, StatementTable } from "@/lib/types";

const TABS: Array<{ kind: StatementKind; label: string }> = [
  { kind: "income", label: "Gelir tablosu" },
  { kind: "balance", label: "Bilanço" },
  { kind: "cashflow", label: "Nakit akışı" },
];

const SHOWN_PERIODS = 8;

export function StatementTabs({ statements }: { statements: StatementTable[] }) {
  const [active, setActive] = useState<StatementKind>("income");
  const table = statements.find((statement) => statement.kind === active);
  const periods = table?.periods.slice(0, SHOWN_PERIODS) ?? [];

  return (
    <section aria-label="Mali tablolar" className="rounded-[6px] border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-2 py-1.5">
        <div role="tablist" className="flex gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab.kind}
              type="button"
              role="tab"
              aria-selected={active === tab.kind}
              onClick={() => setActive(tab.kind)}
              className={`rounded-[6px] px-2.5 py-1.5 font-medium ${active === tab.kind ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="px-2 text-ink-3">Bin TL, kaynaktaki haliyle{active === "balance" ? "" : " (yıl başından kümülatif)"}</span>
      </div>

      {!table || table.rows.length === 0 ? (
        <p className="p-10 text-center text-ink-2">Kaynakta bu şirket için {TABS.find((tab) => tab.kind === active)?.label.toLocaleLowerCase("tr-TR")} yok.</p>
      ) : (
        <div className="max-h-[70dvh] overflow-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 top-0 z-20 min-w-[240px] border-b border-line-strong bg-surface px-4 py-2 text-left font-medium text-ink-2">Kalem</th>
                {periods.map((period) => (
                  <th key={period} scope="col" className="num sticky top-0 z-10 min-w-[108px] border-b border-line-strong bg-surface px-3 py-2 text-right font-medium text-ink-2">
                    {formatPeriod(period)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => {
                const heading = row.indent === 0;
                return (
                  <tr key={`${row.label}-${index}`} className="group">
                    <th
                      scope="row"
                      className={`sticky left-0 z-[5] max-w-[340px] truncate border-b border-line/60 bg-surface py-1.5 pr-3 text-left group-hover:bg-surface-2 ${heading ? "font-medium" : "font-normal text-ink-2"}`}
                      style={{ paddingLeft: 16 + row.indent * 6 }}
                      title={row.label}
                    >
                      {row.label}
                    </th>
                    {periods.map((_, column) => (
                      <td key={column} className={`num border-b border-line/60 px-3 py-1.5 text-right group-hover:bg-surface-2 ${heading ? "font-medium" : ""}`}>
                        {formatStatement(row.values[column])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
