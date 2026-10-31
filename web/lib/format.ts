const EMPTY = "-";

const decimal = (digits: number) =>
  new Intl.NumberFormat("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const TWO = decimal(2);
const ONE = decimal(1);
const ZERO = decimal(0);

type Value = number | null | undefined;

export function formatRatio(value: Value): string {
  return value == null ? EMPTY : TWO.format(value);
}

export function formatPoints(value: Value): string {
  return value == null ? EMPTY : ONE.format(value);
}

export function formatPrice(value: Value): string {
  return value == null ? EMPTY : TWO.format(value);
}

/** TL tutarı: büyüklüğe göre milyar veya milyon. */
export function formatMoney(value: Value): string {
  if (value == null) return EMPTY;
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${ONE.format(value / 1e9)} mr`;
  if (abs >= 1e6) return `${ONE.format(value / 1e6)} mn`;
  return ZERO.format(value);
}

/** Mali tablo hücresi: bin TL. */
export function formatStatement(value: Value): string {
  return value == null ? EMPTY : ZERO.format(value / 1e3);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return EMPTY;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return EMPTY;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value));
}

export function formatPeriod(period: string | null | undefined): string {
  if (!period) return EMPTY;
  const [year, quarter] = period.split("Q");
  return `${year}/${Number(quarter) * 3}`;
}

export const compareTr = new Intl.Collator("tr-TR", { sensitivity: "base" }).compare;

export function foldTr(text: string): string {
  return text.toLocaleLowerCase("tr-TR");
}
