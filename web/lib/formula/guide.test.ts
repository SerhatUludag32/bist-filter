import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIELDS, MACRO_FIELDS, parseFormula } from "./index";
import { conditionFunnel, conditionNotes, describeNode, FIELD_GROUPS, RECIPES } from "./guide";

const PETER_LYNCH = readFileSync(new URL("../../../filtreler/PeterLynch.filter", import.meta.url), "utf8");

describe("rehber içeriği motorla tutarlı", () => {
  const guided = FIELD_GROUPS.flatMap((group) => group.fields);

  it("her alan rehberde var, rehberde olmayan alan yok", () => {
    expect(guided.map((field) => field.key).sort()).toEqual([...FIELDS, ...MACRO_FIELDS].map((field) => field.key).sort());
  });

  it("her örnek geçerli bir formül", () => {
    for (const field of guided) expect(() => parseFormula(field.example), field.example).not.toThrow();
    for (const recipe of RECIPES) expect(() => parseFormula(recipe.source), recipe.title).not.toThrow();
  });
});

describe("describeNode", () => {
  const text = (source: string) => parseFormula(source).conditions.map(describeNode);

  it("alan adlarını ve işaretleri okunur yazar", () => {
    expect(text("NetKarBuyume() > UFE(12) + 15")).toEqual(["Net kâr büyümesi > ÜFE + 15"]);
    expect(text("CariOran() >= 1.5")).toEqual(["Cari oran ≥ 1,5"]);
  });

  it("gereken parantezleri korur", () => {
    expect(text("FiyatKazancOrani() / (NetKarBuyume() - UFE(12)) < 1")).toEqual(["F/K ÷ (Net kâr büyümesi − ÜFE) < 1"]);
    expect(text("(FAVOK() > 1 or CariOran() > 1) and Fiyat() > 0")[0]).toBe("FAVÖK > 1 veya Cari oran > 1");
  });

  it("büyük tutarı okunur yazar", () => {
    expect(text("PiyasaDegeri() > 100e9")).toEqual(["Piyasa değeri > 100 milyar"]);
  });
});

describe("conditionNotes", () => {
  it("koşulun üstündeki son yorumu alır", () => {
    const notes = conditionNotes(parseFormula(PETER_LYNCH));
    expect(notes).toHaveLength(11);
    expect(notes[0]).toContain("Reel kâr büyümesi");
    expect(notes[1]).toBeNull();
    expect(notes[2]).toContain("Satış teyidi");
    expect(notes[5]).toBe("Ucuzluk");
    expect(notes[8]).toBe("Bilanço");
  });
});

describe("conditionFunnel", () => {
  it("koşul başına ve kümülatif sayar", () => {
    const results = [
      [true, true],
      [true, false],
      [false, true],
      [null, true],
    ];
    expect(conditionFunnel(results, 2)).toEqual([
      { passed: 2, unknown: 1, failed: 1, remaining: 2 },
      { passed: 3, unknown: 0, failed: 1, remaining: 1 },
    ]);
  });
});
