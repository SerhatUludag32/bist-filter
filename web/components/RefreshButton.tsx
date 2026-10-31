"use client";

import { ArrowsClockwise } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefreshStatus } from "@/lib/refresh";

const POLL_MS = 15_000;
/** Tetiklenen çalışmanın GitHub listesinde görünmesi birkaç saniye sürer. */
const STARTUP_GRACE_MS = 45_000;

type Notice = { tone: "ok" | "error"; text: string } | null;

export function RefreshButton() {
  const router = useRouter();
  const [status, setStatus] = useState<RefreshStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const startedAt = useRef(0);
  const wasRunning = useRef(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/refresh", { cache: "no-store" });
    if (!response.ok) return;
    const next = (await response.json()) as RefreshStatus;
    const graceActive = Date.now() - startedAt.current < STARTUP_GRACE_MS;
    if (!next.running && graceActive) return;
    if (wasRunning.current && !next.running) {
      router.refresh();
      setNotice(
        next.lastConclusion === "success"
          ? { tone: "ok", text: "Veriler güncellendi." }
          : { tone: "error", text: "Güncelleme başarısız oldu, eski veri gösteriliyor." },
      );
    }
    wasRunning.current = next.running;
    setStatus(next);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ilk durum sunucudan okunur
    void load();
  }, [load]);

  useEffect(() => {
    if (!status?.running) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [status?.running, load]);

  async function start() {
    setStarting(true);
    setNotice(null);
    const response = await fetch("/api/refresh", { method: "POST" });
    setStarting(false);
    if (response.ok) {
      startedAt.current = Date.now();
      wasRunning.current = true;
      setStatus((current) => (current ? { ...current, running: true } : current));
      return;
    }
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    setNotice({ tone: "error", text: body.error ?? "Güncelleme başlatılamadı." });
    void load();
  }

  const running = Boolean(status?.running);
  const waitMinutes = status ? Math.ceil(status.cooldownSeconds / 60) : 0;
  const disabled = !status || !status.configured || running || starting || waitMinutes > 0;
  const title = !status
    ? "Durum kontrol ediliyor"
    : !status.configured
      ? "Güncelleme düğmesi henüz bağlanmadı"
      : running
        ? "Veriler çekiliyor, yaklaşık 8 dakika sürer"
        : waitMinutes > 0
          ? `Yeni güncelleme için ${waitMinutes} dakika bekleyin`
          : "Fiyatları, mali tabloları ve metrikleri kaynaktan yeniden çek";

  return (
    <div className="flex items-center gap-2">
      <span aria-live="polite" className={`hidden max-w-[260px] truncate lg:inline ${notice?.tone === "error" ? "text-negative" : notice ? "text-positive" : "text-ink-3"}`}>
        {notice?.text ?? (running ? "Güncelleniyor, yaklaşık 8 dk" : "")}
      </span>
      <button type="button" onClick={start} disabled={disabled} title={notice?.text ?? title} aria-label={running ? "Veriler güncelleniyor" : "Verileri güncelle"} className="btn w-8 !px-0 sm:w-auto sm:!px-3">
        <ArrowsClockwise size={16} className={running ? "motion-safe:animate-spin" : ""} />
        <span className="hidden sm:inline">{running ? "Güncelleniyor" : "Güncelle"}</span>
      </button>
    </div>
  );
}
