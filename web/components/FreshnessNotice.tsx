import { Warning } from "@phosphor-icons/react/dist/ssr";
import type { Snapshot } from "@/lib/types";
import { formatDateTime } from "@/lib/format";

const STALE_AFTER_MS = 4 * 24 * 60 * 60 * 1000;

function noticeFor(latest: Snapshot | null, lastSuccess: Snapshot | null, now: number): string | null {
  if (!lastSuccess) return "Henüz başarılı bir veri güncellemesi yok.";
  if (latest?.status === "failed") {
    return `Son güncelleme başarısız oldu. Gösterilen veri ${formatDateTime(lastSuccess.finished_at)} tarihli.`;
  }
  if (latest?.status === "running" && now - new Date(latest.started_at).getTime() > 60 * 60 * 1000) {
    return `Son güncelleme tamamlanmadı, veri karışık olabilir. Son başarılı güncelleme: ${formatDateTime(lastSuccess.finished_at)}.`;
  }
  if (now - new Date(lastSuccess.finished_at ?? lastSuccess.started_at).getTime() > STALE_AFTER_MS) {
    return `Veri 4 günden eski. Son başarılı güncelleme: ${formatDateTime(lastSuccess.finished_at)}.`;
  }
  return null;
}

export function FreshnessNotice({ latest, lastSuccess }: { latest: Snapshot | null; lastSuccess: Snapshot | null }) {
  const message = noticeFor(latest, lastSuccess, Date.now());
  if (!message) return null;
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-b border-line bg-warning-soft px-4 py-2 text-warning">
      <Warning size={16} className="shrink-0" />
      <span>{message}</span>
    </div>
  );
}
