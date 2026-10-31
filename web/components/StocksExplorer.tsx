"use client";

import { Columns, DownloadSimple, Funnel, MagnifyingGlass, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { METRIC_COLUMNS, type MetricColumn } from "@/lib/columns";
import { downloadCsv, toCsv } from "@/lib/csv";
import { compareTr, foldTr } from "@/lib/format";
import { rowFlags, type StockRow } from "@/lib/types";
import { DataTable, type Column } from "./DataTable";
import { FlagBadges } from "./FlagBadges";

const COLUMNS_KEY = "hisseler-kolonlar";

type Range = { min: string; max: string };

function parseBound(text: string, scale: number): number | null {
  const value = Number(text.trim().replace(/\./g, "").replace(",", "."));
  return text.trim() === "" || Number.isNaN(value) ? null : value * scale;
}

function Popover({ label, icon, count, children }: { label: string; icon: React.ReactNode; count?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon}
        {label}
        {count ? <span className="badge h-4 bg-accent-soft px-1 text-accent">{count}</span> : null}
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 max-h-[70dvh] w-[320px] max-w-[calc(100vw-24px)] overflow-auto rounded-[6px] border border-line-strong bg-surface p-3 shadow-[0_8px_24px_rgb(20_25_35/0.14)]">
          {children}
        </div>
      )}
    </div>
  );
}

export function StocksExplorer({ rows }: { rows: StockRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("");
  const [warningsOnly, setWarningsOnly] = useState(false);
  const [ranges, setRanges] = useState<Record<string, Range>>({});
  const [visible, setVisible] = useState<Set<string>>(
    () => new Set(METRIC_COLUMNS.filter((column) => column.defaultVisible).map((column) => column.key)),
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem(COLUMNS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcıya özel tercih, sunucuda yok
      if (saved) setVisible(new Set(JSON.parse(saved) as string[]));
    } catch {
      // Tercih okunamazsa varsayılan kolonlar kalır.
    }
  }, []);

  function toggleColumn(key: string) {
    const next = new Set(visible);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setVisible(next);
    try {
      localStorage.setItem(COLUMNS_KEY, JSON.stringify([...next]));
    } catch {
      // Tercih yalnızca bu oturum için geçerli olur.
    }
  }

  const sectors = useMemo(
    () => [...new Set(rows.map((row) => row.sector).filter((value): value is string => Boolean(value)))].sort(compareTr),
    [rows],
  );

  const activeRanges = useMemo(
    () =>
      METRIC_COLUMNS.flatMap((column) => {
        const range = ranges[column.key];
        if (!range) return [];
        const min = parseBound(range.min, column.scale);
        const max = parseBound(range.max, column.scale);
        return min === null && max === null ? [] : [{ column, min, max }];
      }),
    [ranges],
  );

  const filtered = useMemo(() => {
    const query = foldTr(search.trim());
    return rows.filter((row) => {
      if (query && !foldTr(row.code).includes(query) && !foldTr(row.name).includes(query)) return false;
      if (sector === "-" ? row.sector : sector && row.sector !== sector) return false;
      if (warningsOnly && rowFlags(row).length === 0) return false;
      return activeRanges.every(({ column, min, max }) => {
        const value = row[column.key];
        if (value === null) return false;
        return (min === null || value >= min) && (max === null || value <= max);
      });
    });
  }, [rows, search, sector, warningsOnly, activeRanges]);

  const shownMetrics = useMemo(() => METRIC_COLUMNS.filter((column) => visible.has(column.key)), [visible]);

  const columns = useMemo<Column<StockRow>[]>(
    () => [
      {
        id: "code",
        header: "Kod",
        width: 86,
        sortValue: (row) => row.code,
        render: (row) => (
          <Link href={`/hisse/${row.code}`} onClick={(event) => event.stopPropagation()} className="font-semibold hover:text-accent hover:underline">
            {row.code}
          </Link>
        ),
      },
      {
        id: "name",
        header: "Şirket",
        width: 230,
        sortValue: (row) => row.name,
        render: (row) => <span className="truncate text-ink-2" title={row.name}>{row.name}</span>,
      },
      {
        id: "sector",
        header: "Sektör",
        width: 160,
        sortValue: (row) => row.sector,
        render: (row) => <span className="truncate text-ink-2">{row.sector ?? "-"}</span>,
      },
      ...shownMetrics.map(
        (column): Column<StockRow> => ({
          id: column.key,
          header: column.label,
          width: Math.max(104, column.label.length * 8 + 36),
          align: "right",
          sortValue: (row) => row[column.key],
          render: (row) => <MetricCell column={column} value={row[column.key]} />,
        }),
      ),
      {
        id: "flags",
        header: "Uyarı",
        width: 210,
        sortValue: (row) => rowFlags(row).length || null,
        render: (row) => <FlagBadges flags={rowFlags(row)} limit={2} />,
      },
    ],
    [shownMetrics],
  );

  function exportCsv() {
    const header = ["Kod", "Şirket", "Sektör", ...shownMetrics.map((column) => `${column.label} (${column.unit === "mn TL" ? "TL" : column.unit})`), "Uyarı"];
    const body = filtered.map((row) => [row.code, row.name, row.sector, ...shownMetrics.map((column) => row[column.key]), rowFlags(row).join(", ")]);
    downloadCsv("bist-hisseler.csv", toCsv(header, body));
  }

  function clearFilters() {
    setSearch("");
    setSector("");
    setWarningsOnly(false);
    setRanges({});
  }

  const hasFilters = Boolean(search || sector || warningsOnly || activeRanges.length);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4">
        <div className="relative w-full sm:w-60">
          <MagnifyingGlass size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            aria-label="Hisse ara"
            placeholder="Kod veya şirket ara"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="field !pl-8"
          />
        </div>
        <select aria-label="Sektör" value={sector} onChange={(event) => setSector(event.target.value)} className="field !w-auto max-w-[190px]">
          <option value="">Tüm sektörler</option>
          {sectors.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
          <option value="-">Sektörü olmayanlar</option>
        </select>
        <Popover label="Değer aralığı" icon={<Funnel size={15} />} count={activeRanges.length}>
          <div className="grid gap-2">
            {METRIC_COLUMNS.map((column) => (
              <div key={column.key} className="grid grid-cols-[1fr_72px_72px] items-center gap-1.5">
                <span className="truncate" title={column.label}>
                  {column.label} <span className="text-ink-3">({column.unit})</span>
                </span>
                {(["min", "max"] as const).map((bound) => (
                  <input
                    key={bound}
                    inputMode="decimal"
                    aria-label={`${column.label} ${bound === "min" ? "en az" : "en çok"}`}
                    placeholder={bound === "min" ? "En az" : "En çok"}
                    value={ranges[column.key]?.[bound] ?? ""}
                    onChange={(event) =>
                      setRanges({
                        ...ranges,
                        [column.key]: {
                          min: ranges[column.key]?.min ?? "",
                          max: ranges[column.key]?.max ?? "",
                          [bound]: event.target.value,
                        },
                      })
                    }
                    className="field num !h-7 !px-2"
                  />
                ))}
              </div>
            ))}
          </div>
        </Popover>
        <Popover label="Kolonlar" icon={<Columns size={15} />}>
          <div className="grid gap-1.5">
            {METRIC_COLUMNS.map((column) => (
              <label key={column.key} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={visible.has(column.key)} onChange={() => toggleColumn(column.key)} className="accent-accent" />
                {column.label}
              </label>
            ))}
          </div>
        </Popover>
        <label className="flex cursor-pointer items-center gap-1.5 px-1 text-ink-2">
          <input type="checkbox" checked={warningsOnly} onChange={(event) => setWarningsOnly(event.target.checked)} className="accent-accent" />
          Yalnızca uyarılı
        </label>
        {hasFilters && (
          <button type="button" onClick={clearFilters} className="flex items-center gap-1 px-1 text-ink-2 hover:text-ink">
            <X size={13} /> Temizle
          </button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="num text-ink-2" aria-live="polite">{filtered.length} / {rows.length} hisse</span>
          <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className="btn">
            <DownloadSimple size={15} /> CSV
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(row) => row.code}
          initialSort={{ id: "market_cap", direction: "desc" }}
          compare={compareTr}
          onRowClick={(row) => router.push(`/hisse/${row.code}`)}
          empty={rows.length === 0 ? "Henüz veri yok. İlk veri güncellemesi çalışınca hisseler burada görünür." : "Bu filtrelere uyan hisse yok."}
        />
      </div>
    </div>
  );
}

function MetricCell({ column, value }: { column: MetricColumn; value: number | null }) {
  const tone = column.signed && value != null ? (value < 0 ? "text-negative" : "") : "";
  return <span className={`num ${value == null ? "text-ink-3" : tone}`}>{column.format(value)}</span>;
}
