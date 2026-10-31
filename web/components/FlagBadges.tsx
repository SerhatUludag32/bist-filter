import { FLAG_INFO } from "@/lib/types";

export function FlagBadge({ flag }: { flag: string }) {
  const info = FLAG_INFO[flag];
  if (!info) return null;
  const tone = info.tone === "warning" ? "bg-warning-soft text-warning" : "bg-surface-2 text-ink-2";
  return (
    <span className={`badge ${tone}`} title={info.detail}>
      {info.label}
    </span>
  );
}

export function FlagBadges({ flags, limit }: { flags: string[]; limit?: number }) {
  const visible = limit ? flags.slice(0, limit) : flags;
  const hidden = flags.length - visible.length;
  return (
    <span className="inline-flex items-center gap-1">
      {visible.map((flag) => (
        <FlagBadge key={flag} flag={flag} />
      ))}
      {hidden > 0 && (
        <span className="badge bg-surface-2 text-ink-2" title={flags.slice(limit).map((flag) => FLAG_INFO[flag]?.label).join(", ")}>
          +{hidden}
        </span>
      )}
    </span>
  );
}
