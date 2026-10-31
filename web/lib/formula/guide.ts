import { norm, type Formula, type Node } from "./index";

export type FieldGuide = {
  signature: string;
  key: string;
  label: string;
  unit: string;
  meaning: string;
  emptyWhen: string;
  example: string;
};

export const FIELD_GROUPS: Array<{ title: string; fields: FieldGuide[] }> = [
  {
    title: "Büyüme",
    fields: [
      {
        signature: "NetKarBuyume()",
        key: "net_kar_buyume",
        label: "Net kâr büyümesi",
        unit: "puan (62 = %62)",
        meaning: "Son 12 ay ana ortaklık net kârının bir önceki 12 aya göre değişimi.",
        emptyWhen: "Önceki 12 ay zarar veya sıfırsa, ya da dönem eksikse. Birçok şirkette bu yüzden boştur.",
        example: "NetKarBuyume() > 30",
      },
      {
        signature: "SatisBuyume()",
        key: "satis_buyume",
        label: "Satış büyümesi",
        unit: "puan",
        meaning: "Son 12 ay satışların bir önceki 12 aya göre değişimi.",
        emptyWhen: "Finansal şirketlerde, önceki satış sıfırsa veya dönem eksikse.",
        example: "SatisBuyume() > UFE(12)",
      },
    ],
  },
  {
    title: "Değerleme ve piyasa",
    fields: [
      {
        signature: "FiyatKazancOrani()",
        key: "fiyat_kazanc_orani",
        label: "F/K",
        unit: "kat",
        meaning: "Piyasa değeri / son 12 ay net kâr. Zarar eden şirkette negatif olur.",
        emptyWhen: "Son 12 ay kâr sıfırsa veya dönem eksikse.",
        example: "FiyatKazancOrani() > 0 and FiyatKazancOrani() < 15",
      },
      {
        signature: "Fiyat()",
        key: "price",
        label: "Fiyat",
        unit: "TL",
        meaning: "Son veri güncellemesindeki kapanış fiyatı.",
        emptyWhen: "Kaynakta fiyat yoksa.",
        example: "Fiyat() < 100",
      },
      {
        signature: "PiyasaDegeri()",
        key: "market_cap",
        label: "Piyasa değeri",
        unit: "TL",
        meaning: "Şirketin toplam borsa değeri. Tutarlar tam TL'dir: 100 milyar TL için 100e9 yazın.",
        emptyWhen: "Kaynakta değer yoksa.",
        example: "PiyasaDegeri() > 100e9",
      },
    ],
  },
  {
    title: "Sektöre göre kalite",
    fields: [
      {
        signature: "OzsermayeKarlilikSektorYillik()",
        key: "ozsermaye_karlilik_sektor_yillik",
        label: "ROE sektör farkı",
        unit: "puan",
        meaning: "Şirketin özsermaye kârlılığı eksi sektör medyanı. 0'ın üstü, sektör ortasının üstünde demektir.",
        emptyWhen: "Şirketin ROE'si yoksa, sektörü yoksa veya sektörde 5'ten az değer varsa.",
        example: "OzsermayeKarlilikSektorYillik() > 0",
      },
      {
        signature: "BrutKarMarjiSektorYillik()",
        key: "brut_kar_marji_sektor_yillik",
        label: "Brüt marj sektör farkı",
        unit: "puan",
        meaning: "Şirketin brüt kâr marjı eksi sektör medyanı. 0'ın üstü, sektör ortasının üstünde demektir.",
        emptyWhen: "Finansal şirketlerde, sektörü yoksa veya sektörde 5'ten az değer varsa.",
        example: "BrutKarMarjiSektorYillik() > 0",
      },
    ],
  },
  {
    title: "Bilanço",
    fields: [
      {
        signature: "CariOran()",
        key: "cari_oran",
        label: "Cari oran",
        unit: "kat",
        meaning: "Dönen varlıklar / kısa vadeli yükümlülükler. Kısa vadeli borç ödeme gücünü gösterir.",
        emptyWhen: "Finansal şirketlerde veya bilanço yoksa.",
        example: "CariOran() > 1.5",
      },
      {
        signature: "ToplamBorc()",
        key: "toplam_borc",
        label: "Toplam borç",
        unit: "TL",
        meaning: "Kısa ve uzun vadeli finansal borçların toplamı.",
        emptyWhen: "Finansal şirketlerde veya bilanço yoksa.",
        example: "ToplamBorc() / Ozsermaye() < 0.5",
      },
      {
        signature: "Ozsermaye()",
        key: "ozsermaye",
        label: "Özsermaye",
        unit: "TL",
        meaning: "Ana ortaklığa ait özkaynaklar. Negatif olabilir.",
        emptyWhen: "Özkaynak kalemi bulunamazsa.",
        example: "Ozsermaye() > 0",
      },
      {
        signature: "NetBorc()",
        key: "net_borc",
        label: "Net borç",
        unit: "TL",
        meaning: "Toplam finansal borç eksi nakit ve nakit benzerleri. Negatifse şirketin nakdi borcundan fazladır.",
        emptyWhen: "Finansal şirketlerde veya bilanço yoksa.",
        example: "NetBorc() < 0",
      },
      {
        signature: "FAVOK()",
        key: "favok",
        label: "FAVÖK",
        unit: "TL",
        meaning: "Son 12 ay net faaliyet kârı + amortisman.",
        emptyWhen: "Finansal şirketlerde, amortisman kalemi yoksa veya dönem eksikse.",
        example: "FAVOK() > 0 and NetBorc() / FAVOK() < 2",
      },
    ],
  },
  {
    title: "Enflasyon",
    fields: [
      {
        signature: "UFE(12)",
        key: "ufe_12",
        label: "ÜFE",
        unit: "puan",
        meaning: "Yıllık üretici enflasyonu. Tüm hisseler için tek değerdir. Parantezdeki 12 zorunludur.",
        emptyWhen: "Enflasyon verisi alınamadıysa.",
        example: "NetKarBuyume() > UFE(12) + 15",
      },
      {
        signature: "TUFE(12)",
        key: "tufe_12",
        label: "TÜFE",
        unit: "puan",
        meaning: "Yıllık tüketici enflasyonu. Tüm hisseler için tek değerdir. Parantezdeki 12 zorunludur.",
        emptyWhen: "Enflasyon verisi alınamadıysa.",
        example: "SatisBuyume() > TUFE(12)",
      },
    ],
  },
];

export const SYNTAX: Array<{ token: string; meaning: string; example: string }> = [
  { token: "and / ve", meaning: "İki koşul da sağlanmalı", example: "CariOran() > 1 and Ozsermaye() > 0" },
  { token: "or / veya", meaning: "Koşullardan biri yeter", example: "FiyatKazancOrani() < 8 or NetKarBuyume() > 100" },
  { token: "not / degil", meaning: "Koşulun tersi", example: "not NetBorc() > 0" },
  { token: "> < >= <=", meaning: "Büyük, küçük, büyük eşit, küçük eşit", example: "CariOran() >= 1.5" },
  { token: "== !=", meaning: "Eşit, eşit değil", example: "NetBorc() != 0" },
  { token: "+ - * /", meaning: "Dört işlem", example: "ToplamBorc() / Ozsermaye() < 0.35" },
  { token: "( )", meaning: "İşlem önceliği. and, or'dan önce gelir", example: "(CariOran() > 2 or NetBorc() < 0) and FAVOK() > 0" },
  { token: "// veya #", meaning: "Yorum. Satırın kalanı hesaba girmez", example: "// Ucuzluk" },
];

export const SYNTAX_NOTES: string[] = [
  "Ondalık için nokta kullanın: 1,5 değil 1.5.",
  "Yüzdeler puandır: %15 için 15 yazın, 0.15 değil.",
  "Tutarlar tam TL'dir: 100e9, 100 milyar TL demektir.",
  "Büyük küçük harf ve Türkçe karakter fark etmez: FAVÖK() ile favok() aynıdır.",
  "Her koşulda bir karşılaştırma olmalı: yalnızca FAVOK() yazmak hata verir.",
];

export const STATUS_NOTES: Array<{ term: string; detail: string }> = [
  { term: "Geçti", detail: "Tüm koşulları sağladı." },
  { term: "Elendi", detail: "En az bir koşulu sağlamadı." },
  { term: "Belirsiz", detail: "Elenmedi ama bir koşulun verisi yok, karar verilemedi. Bankalarda brüt marj gibi alanlar hep boştur." },
  { term: "Negatif payda", detail: "Bölmede payda negatif çıktı. NetBorc() / FAVOK() < 2 gibi bir koşul zarar eden şirkette yanıltıcı şekilde sağlanabilir." },
];

export const RECIPES: Array<{ title: string; detail: string; source: string }> = [
  {
    title: "Ucuz ve kârlı",
    detail: "Zarar etmeyen ve F/K'sı 10'un altında olanlar.",
    source: "FiyatKazancOrani() > 0\nand FiyatKazancOrani() < 10",
  },
  {
    title: "Enflasyonu yenen büyüme",
    detail: "Hem kâr hem satış büyümesi ÜFE'nin üstünde olanlar.",
    source: "NetKarBuyume() > UFE(12)\nand SatisBuyume() > UFE(12)",
  },
  {
    title: "Net nakit",
    detail: "Nakdi finansal borcundan fazla olan şirketler.",
    source: "NetBorc() < 0",
  },
  {
    title: "Sağlam bilanço",
    detail: "Kısa vadeli ödeme gücü iyi, borcu özsermayeye göre düşük olanlar.",
    source: "CariOran() > 1.5\nand Ozsermaye() > 0\nand ToplamBorc() / Ozsermaye() < 0.5",
  },
  {
    title: "Sektörünün üstünde",
    detail: "ROE ve brüt marjı sektör medyanının üstünde olanlar.",
    source: "OzsermayeKarlilikSektorYillik() > 0\nand BrutKarMarjiSektorYillik() > 0",
  },
  {
    title: "Düşük kaldıraç",
    detail: "FAVÖK'ü pozitif, net borcu 2 yıllık FAVÖK'ün altında olanlar.",
    source: "FAVOK() > 0\nand NetBorc() / FAVOK() < 2",
  },
  {
    title: "Büyük ve ucuz",
    detail: "Piyasa değeri 100 milyar TL üstünde, F/K'sı 15'in altında olanlar.",
    source: "PiyasaDegeri() > 100e9\nand FiyatKazancOrani() > 0\nand FiyatKazancOrani() < 15",
  },
];

const LABELS = new Map(FIELD_GROUPS.flatMap((group) => group.fields).map((field) => [field.key, field.label]));

const NUMBER = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 4 });

function describeNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${NUMBER.format(value / 1e9)} milyar`;
  if (abs >= 1e6) return `${NUMBER.format(value / 1e6)} milyon`;
  return NUMBER.format(value);
}

const COMPARE_SYMBOL: Record<string, string> = { "<": "<", ">": ">", "<=": "≤", ">=": "≥", "==": "=", "!=": "≠" };
const ARITHMETIC_SYMBOL: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };

function precedence(node: Node): number {
  switch (node.type) {
    case "bool":
      return node.op === "or" ? 1 : 2;
    case "not":
      return 3;
    case "compare":
      return 4;
    case "binary":
      return node.op === "+" || node.op === "-" ? 5 : 6;
    case "unary":
      return 7;
    default:
      return 8;
  }
}

function wrap(child: Node, parent: Node, strict = false): string {
  const text = describeNode(child);
  const low = strict ? precedence(child) <= precedence(parent) : precedence(child) < precedence(parent);
  return low ? `(${text})` : text;
}

/** Koşulun alan adları ve matematik işaretleriyle okunur hali. */
export function describeNode(node: Node): string {
  switch (node.type) {
    case "num":
      return describeNumber(node.value);
    case "field":
      return LABELS.get(node.key) ?? node.label;
    case "unary":
      return `${node.op === "-" ? "−" : "+"}${wrap(node.operand, node)}`;
    case "binary":
      return `${wrap(node.left, node)} ${ARITHMETIC_SYMBOL[node.op]} ${wrap(node.right, node, true)}`;
    case "compare":
      return `${wrap(node.left, node)} ${COMPARE_SYMBOL[node.op]} ${wrap(node.right, node)}`;
    case "not":
      return `değil: ${wrap(node.operand, node)}`;
    case "bool":
      return node.operands.map((operand) => wrap(operand, node)).join(node.op === "and" ? " ve " : " veya ");
  }
}

/** Her koşulun hemen üstündeki yorum satırı. Yoksa null. */
export function conditionNotes(formula: Formula): Array<string | null> {
  let previousEnd = 0;
  return formula.conditions.map((condition) => {
    const gap = formula.source.slice(previousEnd, condition.span[0]);
    previousEnd = condition.span[1];
    const comments = [...gap.matchAll(/(?:\/\/|#)[ \t]*([^\n]*)/g)].map((match) => match[1].trim()).filter(Boolean);
    return comments.at(-1) ?? null;
  });
}

export type ConditionFunnelStep = { passed: number; unknown: number; failed: number; remaining: number };

/** Koşul başına sayımlar. `remaining`: bu koşul dahil, buraya kadarkilerin hepsini sağlayanlar. */
export function conditionFunnel(results: Array<Array<boolean | null>>, conditionCount: number): ConditionFunnelStep[] {
  const steps: ConditionFunnelStep[] = [];
  for (let index = 0; index < conditionCount; index++) {
    const step: ConditionFunnelStep = { passed: 0, unknown: 0, failed: 0, remaining: 0 };
    for (const row of results) {
      if (row[index] === true) step.passed++;
      else if (row[index] === false) step.failed++;
      else step.unknown++;
      if (row.slice(0, index + 1).every((value) => value === true)) step.remaining++;
    }
    steps.push(step);
  }
  return steps;
}

export { norm };
