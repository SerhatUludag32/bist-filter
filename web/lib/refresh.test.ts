import { describe, expect, it } from "vitest";
import { COOLDOWN_SECONDS, refreshStatus } from "./refresh";

const NOW = Date.parse("2026-10-31T12:00:00Z");
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

describe("refreshStatus", () => {
  it("hiç çalışma yoksa boşta", () => {
    expect(refreshStatus(null, NOW)).toEqual({ running: false, cooldownSeconds: 0, lastConclusion: null });
  });

  it("kuyrukta veya çalışırken running", () => {
    for (const status of ["queued", "in_progress"]) {
      expect(refreshStatus({ status, conclusion: null, created_at: ago(30) }, NOW).running).toBe(true);
    }
  });

  it("yeni biten çalışmadan sonra bekleme süresi kalır", () => {
    const status = refreshStatus({ status: "completed", conclusion: "success", created_at: ago(600) }, NOW);
    expect(status).toEqual({ running: false, cooldownSeconds: COOLDOWN_SECONDS - 600, lastConclusion: "success" });
  });

  it("bekleme süresi dolunca sıfır olur", () => {
    expect(refreshStatus({ status: "completed", conclusion: "failure", created_at: ago(COOLDOWN_SECONDS + 5) }, NOW).cooldownSeconds).toBe(0);
  });
});
