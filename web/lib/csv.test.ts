import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("BOM, noktalı virgül ve virgüllü ondalık kullanır", () => {
    expect(toCsv(["Kod", "F/K"], [["BIMAS", 14.12]])).toBe("﻿Kod;F/K\r\nBIMAS;14,12\r\n");
  });

  it("boş değeri boş bırakır, özel karakterleri tırnaklar", () => {
    expect(toCsv(["A", "B"], [[null, 'x;"y"']])).toBe('﻿A;B\r\n;"x;""y"""\r\n');
  });
});
