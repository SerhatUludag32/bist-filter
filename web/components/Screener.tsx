"use client";

import { BookOpen, CaretRight, DownloadSimple, FloppyDisk, Trash, Warning, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { METRIC_COLUMNS } from "@/lib/columns";
import { downloadCsv, toCsv } from "@/lib/csv";
import { compareTr, formatDate, formatPoints, formatRatio } from "@/lib/format";
import { evaluate, FormulaError, parseFormula, type Evaluation, type Formula, type Status } from "@/lib/formula";
import { createClient } from "@/lib/supabase/client";
import { rowFlags, type Macro, type SavedFilter, type StockRow } from "@/lib/types";
import { DataTable, type Column } from "./DataTable";
import { FlagBadges } from "./FlagBadges";
import { FormulaEditor } from "./FormulaEditor";
import { FormulaExplainer } from "./FormulaExplainer";
import { FormulaGuide } from "./FormulaGuide";

type Result = { row: StockRow; evaluation: Evaluation };

const TABS: Array<{ status: Status; label: string; hint: string }> = [
  { status: "passed", label: "Geçti", hint: "Tüm koşulları sağlayanlar." },
  { status: "unknown", label: "Belirsiz", hint: "Elenmedi ama eksik veri yüzünden karar verilemedi." },
  { status: "failed", label: "Elendi", hint: "En az bir koşulda takılanlar." },
];

function compute(source: string, rows: StockRow[], macro: Record<string, number>) {
  if (source.trim() === "" || source.split("\n").every((line) => /^\s*(\/\/.*|#.*)?$/.test(line))) {
    return { formula: null, error: null, results: [] as Result[] };
  }
  try {
    const formula = parseFormula(source);
    const results = rows.map((row) => ({ row, evaluation: evaluate(formula, row as never, macro) }));
    return { formula, error: null, results };
  } catch (error) {
    if (error instanceof FormulaError) return { formula: null, error, results: [] as Result[] };
    throw error;
  }
}

function conditionValue(value: number | null | undefined): string {
  if (value == null) return "boş";
  return Math.abs(value) >= 1e6 ? `${formatPoints(value / 1e6)} mn` : formatRatio(value);
}

function ResultPanel({ result, onClose }: { result: Result; onClose: () => void }) {
  const { row, evaluation } = result;
  return (
    <aside aria-label={`${row.code} koşul dökümü`} className="flex h-full flex-col border-t border-line bg-surface lg:border-l lg:border-t-0">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2">
        <Link href={`/hisse/${row.code}`} className="min-w-0 truncate font-semibold hover:text-accent hover:underline">
          {row.code} <span className="font-normal text-ink-2">{row.name}</span>
        </Link>
        <button type="button" onClick={onClose} aria-label="Dökümü kapat" className="btn w-7 !h-7 shrink-0 !px-0"><X size={14} /></button>
      </div>
      <ul className="min-h-0 flex-1 overflow-auto">
        {evaluation.conditions.map((condition, index) => {
          const tone = condition.result === false ? "bg-negative-soft text-negative" : condition.result === null ? "bg-warning-soft text-warning" : "bg-positive-soft text-positive";
          const label = condition.result === false ? "Takıldı" : condition.result === null ? "Eksik" : "Sağladı";
          return (
            <li key={index} className="border-b border-line/60 px-3 py-2">
              <div className="flex items-start justify-between gap-2">
                <code className="num min-w-0 break-words">{condition.text}</code>
                <span className={`badge shrink-0 ${tone}`}>{label}</span>
              </div>
              {condition.op && (
                <p className="num mt-1 text-ink-2">
                  {conditionValue(condition.left)} {condition.op} {conditionValue(condition.right)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {evaluation.negativeDenominators.length > 0 && (
        <p className="flex shrink-0 items-start gap-1.5 border-t border-line bg-warning-soft px-3 py-2 text-warning">
          <Warning size={15} className="mt-0.5 shrink-0" />
          Payda negatif: {evaluation.negativeDenominators.join(", ")}. Bu oran koşulu yanıltıcı şekilde sağlıyor olabilir.
        </p>
      )}
    </aside>
  );
}

export function Screener({ rows, macro, initialFilters }: { rows: StockRow[]; macro: Macro[]; initialFilters: SavedFilter[] }) {
  const [filters, setFilters] = useState(initialFilters);
  const [selectedId, setSelectedId] = useState<number | null>(initialFilters[0]?.id ?? null);
  const [source, setSource] = useState(initialFilters[0]?.source ?? "");
  const [tab, setTab] = useState<Status>("passed");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const macroValues = useMemo(() => Object.fromEntries(macro.map((item) => [item.key, item.value])), [macro]);
  const deferredSource = useDeferredValue(source);
  const { formula, error, results } = useMemo(() => compute(deferredSource, rows, macroValues), [deferredSource, rows, macroValues]);

  const grouped = useMemo(() => {
    const groups: Record<Status, Result[]> = { passed: [], unknown: [], failed: [] };
    results.forEach((result) => groups[result.evaluation.status].push(result));
    return groups;
  }, [results]);

  const selected = filters.find((filter) => filter.id === selectedId) ?? null;
  const dirty = selected ? selected.source !== source : source.trim() !== "";
  const openResult = results.find((result) => result.row.code === openCode) ?? null;
  const columns = useMemo(() => buildColumns(formula, tab), [formula, tab]);

  function selectFilter(id: string) {
    const filter = filters.find((item) => String(item.id) === id);
    setSelectedId(filter?.id ?? null);
    setSource(filter?.source ?? "");
    setNotice(null);
    setOpenCode(null);
  }

  async function save(asNew: boolean) {
    let name = selected?.name;
    if (asNew || !selected) {
      const entered = window.prompt("Filtre adı");
      if (!entered?.trim()) return;
      name = entered.trim();
    }
    setSaving(true);
    setNotice(null);
    const supabase = createClient();
    const now = new Date().toISOString();
    const response =
      !asNew && selected
        ? await supabase.from("saved_filters").update({ source, updated_at: now }).eq("id", selected.id).select().single()
        : await supabase.from("saved_filters").insert({ name, source, updated_at: now }).select().single();
    setSaving(false);
    if (response.error) {
      setNotice({ tone: "error", text: response.error.code === "23505" ? "Bu adla bir filtre zaten var." : "Filtre kaydedilemedi." });
      return;
    }
    const saved = response.data as SavedFilter;
    setFilters((current) => [...current.filter((item) => item.id !== saved.id), saved].sort((a, b) => compareTr(a.name, b.name)));
    setSelectedId(saved.id);
    setNotice({ tone: "ok", text: "Kaydedildi." });
  }

  async function remove() {
    if (!selected || !window.confirm(`"${selected.name}" filtresi silinsin mi?`)) return;
    const response = await createClient().from("saved_filters").delete().eq("id", selected.id);
    if (response.error) {
      setNotice({ tone: "error", text: "Filtre silinemedi." });
      return;
    }
    setFilters((current) => current.filter((item) => item.id !== selected.id));
    setSelectedId(null);
    setNotice({ tone: "ok", text: "Silindi." });
  }

  function exportCsv() {
    const metricColumns = formula ? usedColumns(formula) : [];
    const header = ["Kod", "Şirket", "Sektör", ...metricColumns.map((column) => column.label), "Durum", "Takılan veya eksik koşullar", "Uyarı"];
    const labels: Record<Status, string> = { passed: "Geçti", unknown: "Belirsiz", failed: "Elendi" };
    const body = grouped[tab].map(({ row, evaluation }) => [
      row.code,
      row.name,
      row.sector,
      ...metricColumns.map((column) => row[column.key]),
      labels[evaluation.status],
      evaluation.conditions.filter((condition) => condition.result !== true).map((condition) => condition.text).join(" | "),
      [...rowFlags(row), ...(evaluation.negativeDenominators.length ? ["negatif_payda"] : [])].join(", "),
    ]);
    downloadCsv(`tarama-${labels[tab].toLocaleLowerCase("tr-TR")}.csv`, toCsv(header, body));
  }

  const explained = useMemo(
    () => results.map(({ evaluation }) => ({ status: evaluation.status, conditions: evaluation.conditions.map((condition) => condition.result) })),
    [results],
  );

  function insertField(signature: string) {
    setSource((current) => (current.trim() ? `${current.trimEnd()}\nand ${signature} ` : `${signature} `));
    setGuideOpen(false);
  }

  function applyRecipe(recipe: string) {
    setSelectedId(null);
    setSource(recipe);
    setOpenCode(null);
    setNotice(null);
    setGuideOpen(false);
  }

  const ufe = macro.find((item) => item.key === "ufe_12");
  const macroMissing = formula?.fields.some((field) => field.key in { ufe_12: 1, tufe_12: 1 } && macroValues[field.key] === undefined);

  return (
    <div className="flex h-full flex-col overflow-auto lg:grid lg:grid-cols-[minmax(340px,420px)_minmax(0,1fr)] lg:overflow-hidden">
      <section aria-label="Formül" className="flex shrink-0 flex-col gap-3 border-b border-line bg-surface p-3 lg:min-h-0 lg:overflow-auto lg:border-b-0 lg:border-r sm:p-4">
        <div className="grid gap-1.5">
          <label htmlFor="kayitli" className="font-medium">Kayıtlı filtre</label>
          <select id="kayitli" value={selectedId ?? ""} onChange={(event) => selectFilter(event.target.value)} className="field">
            <option value="">Yeni formül</option>
            {filters.map((filter) => (
              <option key={filter.id} value={filter.id}>{filter.name}</option>
            ))}
          </select>
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="formul" className="font-medium">Formül</label>
            <button type="button" className="btn !h-7" onClick={() => setGuideOpen(true)}>
              <BookOpen size={14} /> Formül rehberi
            </button>
          </div>
          <FormulaEditor value={source} onChange={setSource} invalid={Boolean(error)} describedBy={error ? "formul-hata" : undefined} />
          {error ? (
            <p id="formul-hata" role="alert" className="text-negative">
              Satır {error.line}, kolon {error.column}: {error.message}
            </p>
          ) : (
            <p className="text-ink-3">Yazmaya başlayınca alanlar önerilir. Sonuçlar anında güncellenir.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={saving || !dirty || Boolean(error) || !source.trim()} onClick={() => save(false)}>
            <FloppyDisk size={15} /> Kaydet
          </button>
          {selected && (
            <>
              <button type="button" className="btn" disabled={saving || Boolean(error)} onClick={() => save(true)}>Farklı kaydet</button>
              <button type="button" className="btn w-8 !px-0" aria-label="Filtreyi sil" title="Filtreyi sil" onClick={remove}><Trash size={15} /></button>
            </>
          )}
          {notice && <span role="status" className={notice.tone === "ok" ? "text-positive" : "text-negative"}>{notice.text}</span>}
        </div>

        {formula && <FormulaExplainer formula={formula} results={explained} />}

        <dl className="mt-auto grid gap-1 border-t border-line pt-3 text-ink-2">
          {ufe && (
            <div className="flex justify-between gap-3">
              <dt>UFE(12), {formatDate(ufe.as_of)}</dt>
              <dd className="num text-ink">{formatRatio(ufe.value)}</dd>
            </div>
          )}
          {macro.filter((item) => item.key === "tufe_12").map((item) => (
            <div key={item.key} className="flex justify-between gap-3">
              <dt>TUFE(12), {formatDate(item.as_of)}</dt>
              <dd className="num text-ink">{formatRatio(item.value)}</dd>
            </div>
          ))}
        </dl>
        {macroMissing && <p role="alert" className="text-warning">Enflasyon verisi yok, bu koşullar belirsiz kalacak.</p>}
      </section>

      <section aria-label="Sonuçlar" className="flex min-h-[70dvh] flex-col lg:min-h-0">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
          <div role="tablist" className="flex gap-0.5">
            {TABS.map((item) => (
              <button
                key={item.status}
                type="button"
                role="tab"
                aria-selected={tab === item.status}
                title={item.hint}
                onClick={() => setTab(item.status)}
                className={`flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 font-medium ${tab === item.status ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
              >
                {item.label}
                <span className="num text-ink-2">{grouped[item.status].length}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn ml-auto" disabled={grouped[tab].length === 0} onClick={exportCsv}>
            <DownloadSimple size={15} /> CSV
          </button>
        </div>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-h-[50dvh] lg:min-h-0">
            <DataTable
              rows={grouped[tab]}
              columns={columns}
              rowKey={(result) => result.row.code}
              initialSort={{ id: "market_cap", direction: "desc" }}
              compare={compareTr}
              onRowClick={(result) => setOpenCode(result.row.code)}
              empty={
                error
                  ? "Formüldeki hatayı düzeltince sonuçlar burada görünür."
                  : !formula
                    ? "Soldaki alana bir formül yazın."
                    : tab === "passed"
                      ? "Bu formülden geçen hisse yok."
                      : tab === "unknown"
                        ? "Eksik veri yüzünden belirsiz kalan hisse yok."
                        : "Elenen hisse yok."
              }
            />
          </div>
          {openResult && (
            <div className="h-[46dvh] lg:h-auto lg:min-h-0 lg:w-[340px]">
              <ResultPanel result={openResult} onClose={() => setOpenCode(null)} />
            </div>
          )}
        </div>
      </section>
      <FormulaGuide open={guideOpen} onClose={() => setGuideOpen(false)} onInsert={insertField} onUseRecipe={applyRecipe} />
    </div>
  );
}

function usedColumns(formula: Formula) {
  const keys = new Set(formula.fields.map((field) => field.key));
  return METRIC_COLUMNS.filter((column) => keys.has(column.key));
}

function buildColumns(formula: Formula | null, tab: Status): Column<Result>[] {
  const metrics = formula ? usedColumns(formula) : [];
  return [
    {
      id: "code",
      header: "Kod",
      width: 86,
      sortValue: ({ row }) => row.code,
      render: ({ row }) => (
        <Link href={`/hisse/${row.code}`} onClick={(event) => event.stopPropagation()} className="font-semibold hover:text-accent hover:underline">
          {row.code}
        </Link>
      ),
    },
    {
      id: "name",
      header: "Şirket",
      width: 200,
      sortValue: ({ row }) => row.name,
      render: ({ row }) => <span className="truncate text-ink-2" title={row.name}>{row.name}</span>,
    },
    {
      id: "market_cap",
      header: "Piyasa değeri",
      width: 146,
      align: "right",
      sortValue: ({ row }) => row.market_cap,
      render: ({ row }) => <span className="num">{METRIC_COLUMNS.find((column) => column.key === "market_cap")?.format(row.market_cap)}</span>,
    },
    ...metrics
      .filter((column) => column.key !== "market_cap")
      .map(
        (column): Column<Result> => ({
          id: column.key,
          header: column.label,
          width: Math.max(104, column.label.length * 8 + 36),
          align: "right",
          sortValue: ({ row }) => row[column.key],
          render: ({ row }) => <span className={`num ${row[column.key] == null ? "text-ink-3" : ""}`}>{column.format(row[column.key])}</span>,
        }),
      ),
    ...(tab === "passed"
      ? []
      : [
          {
            id: "blockers",
            header: tab === "failed" ? "Takılan koşul" : "Eksik koşul",
            width: 124,
            align: "right" as const,
            sortValue: ({ evaluation }: Result) => evaluation.conditions.filter((condition) => condition.result === (tab === "failed" ? false : null)).length,
            render: ({ evaluation }: Result) => (
              <span className="num">{evaluation.conditions.filter((condition) => condition.result === (tab === "failed" ? false : null)).length}</span>
            ),
          },
        ]),
    {
      id: "flags",
      header: "Uyarı",
      width: 240,
      sortValue: ({ row, evaluation }) => rowFlags(row).length + evaluation.negativeDenominators.length || null,
      render: ({ row, evaluation }) => (
        <span className="inline-flex items-center gap-1">
          {evaluation.negativeDenominators.length > 0 && (
            <span className="badge bg-warning-soft text-warning" title={`Negatif payda: ${evaluation.negativeDenominators.join(", ")}`}>Negatif payda</span>
          )}
          <FlagBadges flags={rowFlags(row)} limit={evaluation.negativeDenominators.length > 0 ? 1 : 2} />
          <CaretRight size={13} className="ml-auto hidden text-ink-3 group-hover:inline" />
        </span>
      ),
    },
  ];
}
