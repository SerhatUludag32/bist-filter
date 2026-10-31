"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-medium">Veri yüklenemedi.</p>
      <p className="max-w-[46ch] text-ink-2">Veritabanına ulaşılamadı. Supabase ücretsiz planı uzun süre kullanılmayınca duruyor olabilir.</p>
      <button type="button" className="btn" onClick={reset}>Tekrar dene</button>
    </div>
  );
}
