import { StocksExplorer } from "@/components/StocksExplorer";
import { getStockRows } from "@/lib/data";

export const metadata = { title: "Hisseler | BIST Filter" };

export default async function StocksPage() {
  return <StocksExplorer rows={await getStockRows()} />;
}
