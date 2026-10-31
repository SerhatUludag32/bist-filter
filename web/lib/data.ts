import { createClient } from "./supabase/server";
import type { Macro, MetricInput, SavedFilter, Snapshot, StatementTable, StockRow } from "./types";

const MAX_ROWS = 2000;

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function getStockRows(): Promise<StockRow[]> {
  const supabase = await createClient();
  return unwrap(await supabase.from("stock_rows").select("*").order("code").limit(MAX_ROWS)) as StockRow[];
}

export async function getMacro(): Promise<Macro[]> {
  const supabase = await createClient();
  return unwrap(await supabase.from("macro").select("*")) as Macro[];
}

export async function getFreshness(): Promise<{ latest: Snapshot | null; lastSuccess: Snapshot | null }> {
  const supabase = await createClient();
  const columns = "id,started_at,finished_at,status,stock_count,no_statement_count,error_count";
  const latest = unwrap(await supabase.from("snapshots").select(columns).order("id", { ascending: false }).limit(1)) as Snapshot[];
  const success = unwrap(
    await supabase.from("snapshots").select(columns).eq("status", "success").order("id", { ascending: false }).limit(1),
  ) as Snapshot[];
  return { latest: latest[0] ?? null, lastSuccess: success[0] ?? null };
}

export async function getSavedFilters(): Promise<SavedFilter[]> {
  const supabase = await createClient();
  return unwrap(await supabase.from("saved_filters").select("*").order("name")) as SavedFilter[];
}

export type StockDetail = {
  row: StockRow;
  inputs: Record<string, MetricInput>;
  statements: StatementTable[];
  prices: Array<[string, number]>;
};

export async function getStockDetail(code: string): Promise<StockDetail | null> {
  const supabase = await createClient();
  const row = unwrap(await supabase.from("stock_rows").select("*").eq("code", code).maybeSingle()) as StockRow | null;
  if (!row) return null;
  const [metric, statements, prices] = await Promise.all([
    supabase.from("metrics").select("inputs").eq("code", code).maybeSingle(),
    supabase.from("statements").select("kind,periods,rows").eq("code", code),
    supabase.from("prices").select("points").eq("code", code).maybeSingle(),
  ]);
  return {
    row,
    inputs: ((unwrap(metric) as { inputs: Record<string, MetricInput> } | null)?.inputs ?? {}) as Record<string, MetricInput>,
    statements: unwrap(statements) as StatementTable[],
    prices: ((unwrap(prices) as { points: Array<[string, number]> } | null)?.points ?? []) as Array<[string, number]>,
  };
}
