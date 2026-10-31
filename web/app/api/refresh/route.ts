import { NextResponse } from "next/server";
import { refreshStatus, type LatestRun, type RefreshStatus } from "@/lib/refresh";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const REPO = process.env.GITHUB_REPO ?? "SerhatUludag32/bist-filter";
const WORKFLOW = `https://api.github.com/repos/${REPO}/actions/workflows/daily-data.yml`;

function githubHeaders(token: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function latestRun(token: string): Promise<LatestRun> {
  const response = await fetch(`${WORKFLOW}/runs?per_page=1`, { headers: githubHeaders(token), cache: "no-store" });
  if (!response.ok) throw new Error(`GitHub ${response.status}`);
  const body = (await response.json()) as { workflow_runs: NonNullable<LatestRun>[] };
  return body.workflow_runs[0] ?? null;
}

async function signedIn(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return Boolean(data.user);
}

export async function GET() {
  if (!(await signedIn())) return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    const status: RefreshStatus = { configured: false, running: false, cooldownSeconds: 0, lastConclusion: null };
    return NextResponse.json(status);
  }
  try {
    const status: RefreshStatus = { configured: true, ...refreshStatus(await latestRun(token), Date.now()) };
    return NextResponse.json(status);
  } catch {
    return NextResponse.json({ error: "GitHub'a ulaşılamadı" }, { status: 502 });
  }
}

export async function POST() {
  if (!(await signedIn())) return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return NextResponse.json({ error: "Güncelleme düğmesi henüz bağlanmadı" }, { status: 503 });

  try {
    const status = refreshStatus(await latestRun(token), Date.now());
    if (status.running) return NextResponse.json({ error: "Güncelleme zaten çalışıyor" }, { status: 409 });
    if (status.cooldownSeconds > 0) {
      const minutes = Math.ceil(status.cooldownSeconds / 60);
      return NextResponse.json({ error: `Yeni güncelleme için ${minutes} dakika bekleyin` }, { status: 429 });
    }
    const response = await fetch(`${WORKFLOW}/dispatches`, {
      method: "POST",
      headers: githubHeaders(token),
      body: JSON.stringify({ ref: "main" }),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    return NextResponse.json({ started: true }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Güncelleme başlatılamadı. GitHub anahtarının süresi dolmuş olabilir." }, { status: 502 });
  }
}
