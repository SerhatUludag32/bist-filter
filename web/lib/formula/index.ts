/**
 * Formül dili: filtre.py'nin TypeScript karşılığı.
 * Dilbilgisi ve üç değerli mantık aynıdır. Bilinçli farklar spec'in "Formül dili" bölümündedir.
 * Ağ ve React bağımlılığı yoktur.
 */

export type Row = Record<string, number | null | undefined>;

export type FormulaField = {
  name: string;
  key: string;
  signature: string;
  description: string;
};

export const FIELDS: FormulaField[] = [
  { name: "NetKarBuyume", key: "net_kar_buyume", signature: "NetKarBuyume()", description: "Yıllık net kâr büyümesi, puan" },
  { name: "SatisBuyume", key: "satis_buyume", signature: "SatisBuyume()", description: "Yıllık satış büyümesi, puan" },
  { name: "OzsermayeKarlilikSektorYillik", key: "ozsermaye_karlilik_sektor_yillik", signature: "OzsermayeKarlilikSektorYillik()", description: "ROE, sektör medyanından fark, puan" },
  { name: "BrutKarMarjiSektorYillik", key: "brut_kar_marji_sektor_yillik", signature: "BrutKarMarjiSektorYillik()", description: "Brüt marj, sektör medyanından fark, puan" },
  { name: "FiyatKazancOrani", key: "fiyat_kazanc_orani", signature: "FiyatKazancOrani()", description: "F/K, kat" },
  { name: "CariOran", key: "cari_oran", signature: "CariOran()", description: "Cari oran, kat" },
  { name: "ToplamBorc", key: "toplam_borc", signature: "ToplamBorc()", description: "Toplam finansal borç, TL" },
  { name: "Ozsermaye", key: "ozsermaye", signature: "Ozsermaye()", description: "Ana ortaklık özkaynağı, TL" },
  { name: "NetBorc", key: "net_borc", signature: "NetBorc()", description: "Net borç, TL" },
  { name: "FAVOK", key: "favok", signature: "FAVOK()", description: "Son 12 ay FAVÖK, TL" },
  { name: "Fiyat", key: "price", signature: "Fiyat()", description: "Kapanış fiyatı, TL" },
  { name: "PiyasaDegeri", key: "market_cap", signature: "PiyasaDegeri()", description: "Piyasa değeri, TL" },
];

export const MACRO_FIELDS: FormulaField[] = [
  { name: "UFE", key: "ufe_12", signature: "UFE(12)", description: "ÜFE yıllık değişim, puan" },
  { name: "TUFE", key: "tufe_12", signature: "TUFE(12)", description: "TÜFE yıllık değişim, puan" },
];

const TR_FOLD: Record<string, string> = {
  ç: "c", Ç: "C", ğ: "g", Ğ: "G", ı: "i", İ: "I", ö: "o", Ö: "O", ş: "s", Ş: "S", ü: "u", Ü: "U",
  â: "a", Â: "A", î: "i", Î: "I", û: "u", Û: "U", é: "e", É: "E",
};

export function norm(name: string): string {
  return name
    .replace(/[çÇğĞıİöÖşŞüÜâÂîÎûÛéÉ]/g, (c) => TR_FOLD[c])
    .toLowerCase()
    .replace(/[^0-9a-z]/g, "");
}

const FIELD_BY_NORM = new Map(FIELDS.map((f) => [norm(f.name), f]));
const MACRO_BY_CALL = new Map(MACRO_FIELDS.map((f) => [`${norm(f.name)}12`, f]));

export class FormulaError extends Error {
  constructor(
    message: string,
    readonly position: number,
    readonly line: number,
    readonly column: number,
    readonly end: number = position + 1,
  ) {
    super(message);
    this.name = "FormulaError";
  }
}

type Span = [number, number];
export type Node =
  | { type: "num"; span: Span; value: number }
  | { type: "field"; span: Span; key: string; macro: boolean; label: string }
  | { type: "unary"; span: Span; op: "+" | "-"; operand: Node }
  | { type: "binary"; span: Span; op: "+" | "-" | "*" | "/"; left: Node; right: Node }
  | { type: "compare"; span: Span; op: CompareOp; left: Node; right: Node }
  | { type: "bool"; span: Span; op: "and" | "or"; operands: Node[] }
  | { type: "not"; span: Span; operand: Node };

type CompareOp = "<" | ">" | "<=" | ">=" | "==" | "!=";

type Token = { kind: "number" | "ident" | "op"; text: string; pos: number; end: number };

const TOKEN = /\s+|\/\/[^\n]*|#[^\n]*|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([\p{L}_][\p{L}\p{N}_]*)|(<=|>=|==|!=|<>|<|>|[+\-*/(),])/uy;
const KW_AND = new Set(["and", "ve"]);
const KW_OR = new Set(["or", "veya"]);
const KW_NOT = new Set(["not", "degil"]);
const COMPARE = new Set(["<", ">", "<=", ">=", "==", "!=", "<>"]);

function fail(src: string, pos: number, message: string, end = pos + 1): FormulaError {
  const before = src.slice(0, pos);
  const line = before.split("\n").length;
  const column = pos - before.lastIndexOf("\n");
  return new FormulaError(message, pos, line, column, end);
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    TOKEN.lastIndex = i;
    const match = TOKEN.exec(src);
    if (!match) throw fail(src, i, `Anlaşılmayan karakter: ${src[i]}`);
    const [text, number, ident, op] = match;
    if (number !== undefined) tokens.push({ kind: "number", text, pos: i, end: i + text.length });
    else if (ident !== undefined) tokens.push({ kind: "ident", text, pos: i, end: i + text.length });
    else if (op !== undefined) tokens.push({ kind: "op", text, pos: i, end: i + text.length });
    i += text.length;
  }
  return tokens;
}

class Parser {
  private i = 0;
  private readonly tokens: Token[];

  constructor(private readonly src: string) {
    this.tokens = tokenize(src);
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private isKeyword(set: Set<string>): boolean {
    const t = this.peek();
    return t?.kind === "ident" && set.has(norm(t.text));
  }

  private isOp(...ops: string[]): boolean {
    const t = this.peek();
    return t?.kind === "op" && ops.includes(t.text);
  }

  private errorHere(message: string): FormulaError {
    const t = this.peek();
    return t ? fail(this.src, t.pos, message, t.end) : fail(this.src, this.src.length, message);
  }

  parse(): Node {
    if (this.tokens.length === 0) throw fail(this.src, 0, "Formül boş");
    const node = this.parseOr();
    const rest = this.peek();
    if (rest?.text === ",") throw this.errorHere("Ondalık için nokta kullanın: 1,5 değil 1.5");
    if (rest) throw this.errorHere(`Beklenmeyen ifade: ${rest.text} (eksik "and" olabilir)`);
    return node;
  }

  private parseOr(): Node {
    const parts = [this.parseAnd()];
    while (this.isKeyword(KW_OR)) {
      this.i++;
      parts.push(this.parseAnd());
    }
    return parts.length === 1 ? parts[0] : { type: "bool", op: "or", operands: parts, span: [parts[0].span[0], parts.at(-1)!.span[1]] };
  }

  private parseAnd(): Node {
    const parts = [this.parseNot()];
    while (this.isKeyword(KW_AND)) {
      this.i++;
      parts.push(this.parseNot());
    }
    return parts.length === 1 ? parts[0] : { type: "bool", op: "and", operands: parts, span: [parts[0].span[0], parts.at(-1)!.span[1]] };
  }

  private parseNot(): Node {
    if (this.isKeyword(KW_NOT)) {
      const t = this.tokens[this.i++];
      const operand = this.parseNot();
      return { type: "not", operand, span: [t.pos, operand.span[1]] };
    }
    return this.parseCompare();
  }

  private parseCompare(): Node {
    const left = this.parseAdd();
    const t = this.peek();
    if (t?.kind === "op" && COMPARE.has(t.text)) {
      this.i++;
      const right = this.parseAdd();
      const op = (t.text === "<>" ? "!=" : t.text) as CompareOp;
      return { type: "compare", op, left, right, span: [left.span[0], right.span[1]] };
    }
    return left;
  }

  private parseAdd(): Node {
    let left = this.parseMul();
    while (this.isOp("+", "-")) {
      const op = this.tokens[this.i++].text as "+" | "-";
      const right = this.parseMul();
      left = { type: "binary", op, left, right, span: [left.span[0], right.span[1]] };
    }
    return left;
  }

  private parseMul(): Node {
    let left = this.parseUnary();
    while (this.isOp("*", "/")) {
      const op = this.tokens[this.i++].text as "*" | "/";
      const right = this.parseUnary();
      left = { type: "binary", op, left, right, span: [left.span[0], right.span[1]] };
    }
    return left;
  }

  private parseUnary(): Node {
    if (this.isOp("-", "+")) {
      const t = this.tokens[this.i++];
      const operand = this.parseUnary();
      return { type: "unary", op: t.text as "+" | "-", operand, span: [t.pos, operand.span[1]] };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Node {
    const t = this.peek();
    if (!t) throw this.errorHere("Formül beklenmedik şekilde bitti");
    if (t.kind === "number") {
      this.i++;
      return { type: "num", value: Number(t.text), span: [t.pos, t.end] };
    }
    if (t.kind === "ident") return this.parseField(t);
    if (this.isOp("(")) {
      this.i++;
      const inner = this.parseOr();
      if (!this.isOp(")")) throw this.errorHere('")" bekleniyordu');
      this.i++;
      return inner;
    }
    throw this.errorHere(`Beklenmeyen simge: ${t.text}`);
  }

  private parseField(t: Token): Node {
    this.i++;
    let end = t.end;
    const args: string[] = [];
    if (this.isOp("(")) {
      this.i++;
      while (!this.isOp(")")) {
        const arg = this.peek();
        if (arg?.kind !== "number") throw this.errorHere(`${t.text}(...) argümanı sabit sayı olmalı, örnek: UFE(12)`);
        args.push(String(Number(arg.text)));
        this.i++;
        if (this.isOp(",")) this.i++;
        else if (!this.isOp(")")) throw this.errorHere('")" bekleniyordu');
      }
      end = this.tokens[this.i++].end;
    }

    const name = norm(t.text);
    if (args.length === 0) {
      const field = FIELD_BY_NORM.get(name);
      if (field) return { type: "field", key: field.key, macro: false, label: field.signature, span: [t.pos, end] };
    } else {
      const macro = MACRO_BY_CALL.get(name + args.join(""));
      if (macro) return { type: "field", key: macro.key, macro: true, label: macro.signature, span: [t.pos, end] };
    }
    throw fail(this.src, t.pos, `Bilinmeyen alan: ${this.src.slice(t.pos, end)}`, end);
  }
}

type Kind = "number" | "boolean";

function kindOf(node: Node, src: string): Kind {
  const requireKind = (child: Node, wanted: Kind, message: string) => {
    if (kindOf(child, src) !== wanted) throw fail(src, child.span[0], message, child.span[1]);
  };
  switch (node.type) {
    case "num":
    case "field":
      return "number";
    case "unary":
      requireKind(node.operand, "number", "İşaret yalnızca sayıya uygulanır");
      return "number";
    case "binary":
      requireKind(node.left, "number", "Aritmetik işlem sayı ister");
      requireKind(node.right, "number", "Aritmetik işlem sayı ister");
      return "number";
    case "compare":
      requireKind(node.left, "number", "Karşılaştırma sayı ister");
      requireKind(node.right, "number", "Karşılaştırma sayı ister");
      return "boolean";
    case "not":
      requireKind(node.operand, "boolean", '"not" bir koşul ister, örnek: not F > 1');
      return "boolean";
    case "bool":
      for (const operand of node.operands) {
        requireKind(operand, "boolean", `"${node.op}" iki yanında koşul ister, örnek: A > 1 and B < 2`);
      }
      return "boolean";
  }
}

export type Formula = {
  source: string;
  ast: Node;
  conditions: Node[];
  fields: FormulaField[];
};

function collectFields(node: Node, found: Map<string, FormulaField>): void {
  switch (node.type) {
    case "field": {
      const field = FIELDS.find((f) => f.key === node.key) ?? MACRO_FIELDS.find((f) => f.key === node.key);
      if (field) found.set(field.key, field);
      return;
    }
    case "unary":
    case "not":
      collectFields(node.operand, found);
      return;
    case "binary":
    case "compare":
      collectFields(node.left, found);
      collectFields(node.right, found);
      return;
    case "bool":
      node.operands.forEach((operand) => collectFields(operand, found));
      return;
  }
}

/** Formülü ayrıştırır ve tip denetiminden geçirir. Hatada FormulaError fırlatır. */
export function parseFormula(source: string): Formula {
  const ast = new Parser(source).parse();
  if (kindOf(ast, source) !== "boolean") {
    throw fail(source, ast.span[0], "Formül bir koşul olmalı, örnek: FiyatKazancOrani() < 20", ast.span[1]);
  }
  const found = new Map<string, FormulaField>();
  collectFields(ast, found);
  return {
    source,
    ast,
    conditions: ast.type === "bool" && ast.op === "and" ? ast.operands : [ast],
    fields: [...found.values()],
  };
}

type Value = number | boolean | null;

function evaluateNode(node: Node, row: Row, macro: Row, warnings: Set<string>, source: string): Value {
  switch (node.type) {
    case "num":
      return node.value;
    case "field": {
      const value = node.macro ? macro[node.key] : row[node.key];
      return value === undefined || value === null ? null : value;
    }
    case "unary": {
      const value = evaluateNode(node.operand, row, macro, warnings, source) as number | null;
      if (value === null) return null;
      return node.op === "-" ? -value : value;
    }
    case "binary": {
      const left = evaluateNode(node.left, row, macro, warnings, source) as number | null;
      const right = evaluateNode(node.right, row, macro, warnings, source) as number | null;
      if (left === null || right === null) return null;
      if (node.op === "+") return left + right;
      if (node.op === "-") return left - right;
      if (node.op === "*") return left * right;
      if (right === 0) return null;
      if (right < 0) warnings.add(source.slice(node.right.span[0], node.right.span[1]).trim());
      return left / right;
    }
    case "compare": {
      const left = evaluateNode(node.left, row, macro, warnings, source) as number | null;
      const right = evaluateNode(node.right, row, macro, warnings, source) as number | null;
      if (left === null || right === null) return null;
      switch (node.op) {
        case "<": return left < right;
        case ">": return left > right;
        case "<=": return left <= right;
        case ">=": return left >= right;
        case "==": return left === right;
        case "!=": return left !== right;
      }
      break;
    }
    case "not": {
      const value = evaluateNode(node.operand, row, macro, warnings, source);
      return value === null ? null : !value;
    }
    case "bool": {
      const results = node.operands.map((operand) => evaluateNode(operand, row, macro, warnings, source));
      if (node.op === "and") {
        if (results.includes(false)) return false;
        return results.includes(null) ? null : true;
      }
      if (results.includes(true)) return true;
      return results.includes(null) ? null : false;
    }
  }
  return null;
}

export type Status = "passed" | "failed" | "unknown";

export type ConditionResult = {
  text: string;
  result: boolean | null;
  left?: number | null;
  right?: number | null;
  op?: string;
};

export type Evaluation = {
  status: Status;
  conditions: ConditionResult[];
  /** Negatif çıkan bölme paydaları. Sonucu değiştirmez, kullanıcıya gösterilir. */
  negativeDenominators: string[];
};

function clean(source: string, span: Span): string {
  return source
    .slice(span[0], span[1])
    .replace(/(\/\/|#)[^\n]*/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function evaluate(formula: Formula, row: Row, macro: Row): Evaluation {
  const warnings = new Set<string>();
  const conditions = formula.conditions.map((node): ConditionResult => {
    const result = evaluateNode(node, row, macro, warnings, formula.source) as boolean | null;
    const base: ConditionResult = { text: clean(formula.source, node.span), result };
    if (node.type !== "compare") return base;
    const ignored = new Set<string>();
    return {
      ...base,
      op: node.op,
      left: evaluateNode(node.left, row, macro, ignored, formula.source) as number | null,
      right: evaluateNode(node.right, row, macro, ignored, formula.source) as number | null,
    };
  });
  const results = conditions.map((c) => c.result);
  const status: Status = results.includes(false) ? "failed" : results.includes(null) ? "unknown" : "passed";
  return { status, conditions, negativeDenominators: [...warnings] };
}
