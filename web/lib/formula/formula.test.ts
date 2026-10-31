import { describe, expect, it } from "vitest";
import golden from "./golden.json";
import { evaluate, FormulaError, parseFormula, type Row } from "./index";

describe("filtre.py ile uyum (golden)", () => {
  const rows = golden.rows as Array<Row & { code: string }>;
  for (const testCase of golden.cases) {
    it(testCase.source.split("\n")[0].slice(0, 70), () => {
      const formula = parseFormula(testCase.source);
      for (const row of rows) {
        const result = evaluate(formula, row, golden.macro);
        const expected = (testCase.expected as Record<string, { status: string; conditions: Array<boolean | null> }>)[row.code as unknown as string];
        expect(result.status, row.code as unknown as string).toBe(expected.status);
        expect(result.conditions.map((c) => c.result), row.code as unknown as string).toEqual(expected.conditions);
      }
    });
  }
});

describe("bilinçli farklar: filtre.py sessizce çalışır, burada hata verilir", () => {
  it.each([
    ["FAVOK()", "koşul olmalı"],
    ["5 or 0", '"or"'],
    ["not 5", '"not"'],
    ["(FAVOK() > 1) + 1", "Aritmetik"],
    ["(FAVOK() > 1) == 1", "Karşılaştırma"],
    ["-(FAVOK() > 1) < 0", "İşaret"],
  ])("%s", (source, message) => {
    expect(() => parseFormula(source)).toThrowError(message);
  });
});

describe("hatalar konum bildirir", () => {
  it("bilinmeyen alan", () => {
    try {
      parseFormula("FAVOK() > 0\nand Yanlis() > 1");
      expect.unreachable();
    } catch (error) {
      const e = error as FormulaError;
      expect(e).toBeInstanceOf(FormulaError);
      expect(e.message).toContain("Yanlis()");
      expect([e.line, e.column]).toEqual([2, 5]);
    }
  });

  it.each([
    ["", "boş"],
    ["FAVOK() > 0 CariOran() > 1", 'eksik "and"'],
    ["(FAVOK() > 0", '")"'],
    ["FAVOK() >", "bitti"],
    ["FAVOK() @ 1", "Anlaşılmayan"],
    ["FAVOK() > 0 && CariOran() > 1", "Anlaşılmayan"],
    ["UFE(6) > 1", "Bilinmeyen"],
    ["CariOran() > 1,5", "nokta"],
    ["UFE(FAVOK()) > 1", "sabit sayı"],
  ])("%j", (source, message) => {
    expect(() => parseFormula(source)).toThrowError(message);
  });
});

describe("site davranışı", () => {
  it("makro değer yoksa çökmez, belirsiz olur", () => {
    const result = evaluate(parseFormula("NetKarBuyume() > UFE(12)"), { net_kar_buyume: 5 }, {});
    expect(result.status).toBe("unknown");
  });

  it("Türkçe karakter ve büyük küçük harf fark etmez", () => {
    const result = evaluate(parseFormula("FAVÖK() > 0 VE özsermaye() > 0"), { favok: 1, ozsermaye: 1 }, {});
    expect(result.status).toBe("passed");
  });

  it("fiyat ve piyasa değeri kullanılabilir", () => {
    const result = evaluate(parseFormula("Fiyat() > 1 and PiyasaDegeri() > 1"), { price: 2, market_cap: 2 }, {});
    expect(result.status).toBe("passed");
  });

  it("negatif payda sonucu değiştirmez ama raporlanır", () => {
    const result = evaluate(parseFormula("NetBorc() / FAVOK() < 2"), { net_borc: 5, favok: -5 }, {});
    expect(result.status).toBe("passed");
    expect(result.negativeDenominators).toEqual(["FAVOK()"]);
  });

  it("sıfıra bölme belirsizdir", () => {
    expect(evaluate(parseFormula("NetBorc() / FAVOK() < 2"), { net_borc: 5, favok: 0 }, {}).status).toBe("unknown");
  });

  it("koşul raporu iki tarafın değerini ve yorumsuz metni verir", () => {
    const formula = parseFormula("FAVOK() // kâr\n  > 10");
    const [condition] = evaluate(formula, { favok: 3 }, {}).conditions;
    expect(condition).toMatchObject({ result: false, left: 3, right: 10, op: ">", text: "FAVOK() > 10" });
  });

  it("kullanılan alanları listeler", () => {
    const formula = parseFormula("FAVOK() > UFE(12) and FAVOK() < 5");
    expect(formula.fields.map((f) => f.key)).toEqual(["favok", "ufe_12"]);
  });
});
