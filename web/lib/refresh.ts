/** Veri güncelleme düğmesinin durum kuralları. Ağ yok, test edilebilir. */

export const COOLDOWN_SECONDS = 15 * 60;

export type LatestRun = { status: string; conclusion: string | null; created_at: string } | null;

export type RefreshStatus = {
  configured: boolean;
  running: boolean;
  cooldownSeconds: number;
  lastConclusion: string | null;
};

export function refreshStatus(run: LatestRun, now: number): Omit<RefreshStatus, "configured"> {
  if (!run) return { running: false, cooldownSeconds: 0, lastConclusion: null };
  const running = run.status !== "completed";
  const age = Math.floor((now - new Date(run.created_at).getTime()) / 1000);
  return {
    running,
    cooldownSeconds: running ? 0 : Math.max(0, COOLDOWN_SECONDS - age),
    lastConclusion: running ? null : run.conclusion,
  };
}
