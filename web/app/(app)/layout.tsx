import { FreshnessNotice } from "@/components/FreshnessNotice";
import { TopNav } from "@/components/TopNav";
import { getFreshness } from "@/lib/data";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const freshness = await getFreshness();
  return (
    <div className="flex h-[100dvh] flex-col">
      <TopNav lastSuccess={freshness.lastSuccess?.finished_at ?? null} />
      <FreshnessNotice {...freshness} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
