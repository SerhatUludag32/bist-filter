import { Screener } from "@/components/Screener";
import { getMacro, getSavedFilters, getStockRows } from "@/lib/data";

export const metadata = { title: "Tarama | BIST Filter" };

export default async function ScreenPage() {
  const [rows, macro, filters] = await Promise.all([getStockRows(), getMacro(), getSavedFilters()]);
  return <Screener rows={rows} macro={macro} initialFilters={filters} />;
}
