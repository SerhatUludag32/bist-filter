"use client";

import { Moon, SignOut, Sun } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { RefreshButton } from "./RefreshButton";

const LINKS = [
  { href: "/hisseler", label: "Hisseler", match: ["/hisseler", "/hisse/"] },
  { href: "/tarama", label: "Tarama", match: ["/tarama"] },
];

function ThemeToggle() {
  const [, rerender] = useState(0);
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Depolama kapalıysa tema yalnızca bu sayfa için değişir.
    }
    rerender((n) => n + 1);
  }
  return (
    <button type="button" onClick={toggle} className="btn w-8 !px-0" aria-label="Temayı değiştir" title="Temayı değiştir">
      <Sun size={16} className="hidden dark:block" />
      <Moon size={16} className="dark:hidden" />
    </button>
  );
}

export function TopNav({ lastSuccess }: { lastSuccess: string | null }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/giris");
    router.refresh();
  }

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-surface px-3 sm:px-4">
      <Link href="/hisseler" className="mr-3 font-semibold tracking-tight">BIST Filter</Link>
      <nav className="flex items-center gap-0.5">
        {LINKS.map((link) => {
          const active = link.match.some((prefix) => pathname.startsWith(prefix));
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-[6px] px-2.5 py-1.5 font-medium ${active ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <span className="hidden text-ink-3 md:inline">Son güncelleme: {formatDateTime(lastSuccess)}</span>
        <RefreshButton />
        <ThemeToggle />
        <button type="button" onClick={signOut} className="btn w-8 !px-0" aria-label="Çıkış yap" title="Çıkış yap">
          <SignOut size={16} />
        </button>
      </div>
    </header>
  );
}
