"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Step = "email" | "code";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    // Listede olmayan mail, listede olanla aynı görünür. Diğer hatalar gizlenmez:
    // yoksa yapılandırma veya kota sorununda kullanıcı hiç gelmeyecek bir kodu bekler.
    if (authError && authError.code !== "otp_disabled") {
      setError("Kod şu anda gönderilemedi. Birkaç dakika sonra tekrar deneyin.");
      return;
    }
    setStep("code");
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    });
    if (authError) {
      setBusy(false);
      setError("Kod hatalı veya süresi dolmuş.");
      return;
    }
    router.replace("/hisseler");
    router.refresh();
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-4">
      <div className="w-full max-w-[360px]">
        <h1 className="text-xl font-semibold tracking-tight">BIST Filter</h1>

        {step === "email" ? (
          <form onSubmit={requestCode} className="mt-6 grid gap-4">
            <div className="grid gap-1.5">
              <label htmlFor="email" className="font-medium">E-posta</label>
              <input
                id="email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="field"
                style={{ height: 38 }}
              />
            </div>
            {error && <p role="alert" className="text-negative">{error}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary" style={{ height: 38 }}>
              {busy ? "Gönderiliyor" : "Kod gönder"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="mt-6 grid gap-4">
            <p className="text-ink-2">
              Bu adres izinliyse <span className="font-medium text-ink">{email}</span> adresine 6 haneli kod gönderildi.
            </p>
            <div className="grid gap-1.5">
              <label htmlFor="code" className="font-medium">Giriş kodu</label>
              <input
                id="code"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className="field num"
                style={{ height: 38, fontSize: 18, letterSpacing: "0.3em" }}
              />
            </div>
            {error && <p role="alert" className="text-negative">{error}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary" style={{ height: 38 }}>
              {busy ? "Kontrol ediliyor" : "Giriş yap"}
            </button>
            <button
              type="button"
              className="justify-self-start text-ink-2 underline underline-offset-2"
              onClick={() => {
                setStep("email");
                setCode("");
                setError(null);
              }}
            >
              Farklı e-posta kullan
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
