import { describe, expect, it } from "vitest";
import { decodeText, detectDelimiter, parseCsv, toCsv } from "./csv.js";

describe("csv", () => {
  it("parses quotes, escaped quotes, embedded newlines, CRLF and a BOM", () => {
    const text = '\uFEFFmarque;nom;description\r\nLattafa;"Khamrah ""Qahwa""";"Ligne 1\nLigne 2"\r\n\r\nArmaf;Club;\r\n';
    expect(parseCsv(text)).toEqual([
      ["marque", "nom", "description"],
      ["Lattafa", 'Khamrah "Qahwa"', "Ligne 1\nLigne 2"],
      ["Armaf", "Club", ""],
    ]);
  });
  it("detects the delimiter from the header", () => {
    expect(detectDelimiter("a,b,c\n1;2")).toBe(",");
    expect(detectDelimiter("a;b;c")).toBe(";");
  });
  it("writes Excel-friendly CSV and neutralises formulas", () => {
    expect(toCsv([["a;b", "=1+1", 42, null], ["-x", 'q"q']])).toBe('\uFEFF"a;b";\'=1+1;42;\r\n\'-x;"q""q"\r\n');
  });
  it("falls back to Windows-1252 for non UTF-8 files", () => {
    expect(decodeText(Buffer.from([0x63, 0x61, 0x74, 0xe9]))).toBe("caté");
    expect(decodeText(Buffer.from("عود", "utf8"))).toBe("عود");
  });
});
