import { describe, expect, it } from "vitest";
import { centsToDecimal, formatBRL, formatDateOnly, formatDateTime } from "./money";
import { checkBrPhone, isValidEmail, mailtoLink, maskBrPhone, waLink } from "./phone";
import { accentTheme, contrastRatio, ensureContrast, parseHexColor, readableForeground } from "./color";

const plain = (value: string) => value.replace(/\u00a0/g, " ");

describe("money", () => {
  it("formats integer centavos as BRL", () => {
    expect(plain(formatBRL(12990))).toBe("R$ 129,90");
    expect(plain(formatBRL(0))).toBe("R$ 0,00");
    expect(plain(formatBRL(5))).toBe("R$ 0,05");
    expect(plain(formatBRL(123456789))).toBe("R$ 1.234.567,89");
  });

  it("does not invent a price for values that are not safe integers", () => {
    expect(formatBRL(Number.NaN)).toBe("—");
    expect(formatBRL(12.5)).toBe("—");
    expect(formatBRL(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("builds the decimal string schema.org expects", () => {
    expect(centsToDecimal(12990)).toBe("129.90");
    expect(centsToDecimal(5)).toBe("0.05");
    expect(centsToDecimal(100)).toBe("1.00");
  });

  it("formats dates without time zone drift", () => {
    expect(formatDateOnly("2026-12-24")).toBe("24/12/2026");
    expect(formatDateOnly("2026-12-24T00:00:00Z")).toBe("24/12/2026");
    expect(formatDateOnly(null)).toBeNull();
    expect(formatDateOnly("amanhã")).toBeNull();
    expect(formatDateTime("2026-12-24T15:30:00Z")).toMatch(/^24\/12\/2026,? 12:30$/);
    expect(formatDateTime("nope")).toBeNull();
  });
});

describe("maskBrPhone", () => {
  it("masks while typing", () => {
    expect(maskBrPhone("")).toBe("");
    expect(maskBrPhone("4")).toBe("(4");
    expect(maskBrPhone("45")).toBe("(45");
    expect(maskBrPhone("459")).toBe("(45) 9");
    expect(maskBrPhone("45999")).toBe("(45) 999");
    expect(maskBrPhone("4599999")).toBe("(45) 9999-9");
    expect(maskBrPhone("45999990000")).toBe("(45) 99999-0000");
    expect(maskBrPhone("4532220000")).toBe("(45) 3222-0000");
  });

  it("ignores junk, extra digits and a pasted +55", () => {
    expect(maskBrPhone("(45) 99999-0000")).toBe("(45) 99999-0000");
    expect(maskBrPhone("45999990000123")).toBe("(45) 99999-0000");
    expect(maskBrPhone("+55 45 99999-0000")).toBe("(45) 99999-0000");
    expect(maskBrPhone("+55 4")).toBe("(4");
    expect(maskBrPhone("abc")).toBe("");
  });
});

describe("checkBrPhone", () => {
  it("accepts mobiles and landlines in many shapes", () => {
    for (const input of ["(45) 99999-0000", "45999990000", "+55 45 99999-0000", "5545999990000", "+5545999990000", "0055 45 99999-0000"]) {
      expect(checkBrPhone(input)).toEqual({ valid: true, e164: "+5545999990000", api: "+55 45 99999-0000" });
    }
    expect(checkBrPhone("(45) 3222-0000")).toEqual({ valid: true, e164: "+554532220000", api: "+55 45 3222-0000" });
  });

  it("treats DDD 55 as a DDD, not a country code", () => {
    expect(checkBrPhone("(55) 99999-0000")).toMatchObject({ valid: true, e164: "+5555999990000" });
  });

  it.each(["", "123", "(45) 9999-000", "(45) 89999-0000", "(10) 99999-0000", "(05) 99999-0000", "(45) 1222-0000", "+1 415 555 2671", "999999999999999"])(
    "rejects %j",
    (input) => {
      expect(checkBrPhone(input).valid).toBe(false);
    },
  );
});

describe("email", () => {
  it("validates", () => {
    expect(isValidEmail("nome@exemplo.com.br")).toBe(true);
    expect(isValidEmail(" nome@exemplo.com ")).toBe(true);
    for (const bad of ["", "nome", "nome@", "@exemplo.com", "nome@exemplo", "a b@exemplo.com", "a@b.c"]) expect(isValidEmail(bad)).toBe(false);
  });

  it("only builds mailto links that cannot smuggle headers", () => {
    expect(mailtoLink("contato@loja.com.br")).toBe("mailto:contato@loja.com.br");
    expect(mailtoLink("a@b.com?cc=evil@x.com")).toBeNull();
    expect(mailtoLink("a@b.com&bcc=x")).toBeNull();
    expect(mailtoLink("a b@c.com")).toBeNull();
    expect(mailtoLink(null)).toBeNull();
  });
});

describe("waLink", () => {
  it("builds wa.me links with digits only", () => {
    expect(waLink("+55 (45) 99999-0000")).toBe("https://wa.me/5545999990000");
    expect(waLink("5545999990000")).toBe("https://wa.me/5545999990000");
  });

  it("adds +55 to national numbers (10-11 digits)", () => {
    expect(waLink("(45) 99999-0000")).toBe("https://wa.me/5545999990000");
    expect(waLink("45 3222-0000")).toBe("https://wa.me/554532220000");
  });

  it("keeps other international numbers and supports a prefilled message", () => {
    expect(waLink("+595 981 123456")).toBe("https://wa.me/595981123456");
    expect(waLink("0055 45 99999-0000")).toBe("https://wa.me/5545999990000");
    expect(waLink("45999990000", "Olá! Pedido #A1")).toBe("https://wa.me/5545999990000?text=Ol%C3%A1!%20Pedido%20%23A1");
  });

  it("returns null when there is no plausible number", () => {
    for (const bad of [null, undefined, "", "abc", "123", "1".repeat(16)]) expect(waLink(bad)).toBeNull();
  });

  it("never lets non-digits into the URL", () => {
    expect(waLink("45999990000/../evil?x=1")).toMatch(/^https:\/\/wa\.me\/\d+$/);
  });
});

describe("color", () => {
  it("validates #rrggbb strictly and lowercases", () => {
    expect(parseHexColor("#1A2B3C")).toBe("#1a2b3c");
    for (const bad of ["1a2b3c", "#abc", "#12345g", "#1a2b3c;", "red", "url(x)", "#1a2b3c}</style><script>", "", null, undefined]) {
      expect(parseHexColor(bad as string | null | undefined)).toBeNull();
    }
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("picks a readable foreground", () => {
    expect(readableForeground("#ffffff")).toBe("#000000");
    expect(readableForeground("#000000")).toBe("#ffffff");
    expect(readableForeground("#1d4ed8")).toBe("#ffffff");
    expect(readableForeground("#facc15")).toBe("#000000");
    for (const color of ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#808080", "#ff7f00"]) {
      expect(contrastRatio(color, readableForeground(color))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("darkens brand colors until text on white is accessible", () => {
    expect(ensureContrast("#1d4ed8")).toBe("#1d4ed8");
    const light = ensureContrast("#facc15");
    expect(light).not.toBe("#facc15");
    expect(contrastRatio(light, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ensureContrast("#ffffff"), "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("builds a safe theme and falls back for invalid colors", () => {
    expect(accentTheme("#facc15")).toMatchObject({ accent: "#facc15", foreground: "#000000" });
    const fallback = accentTheme("red; background:url(x)");
    expect(fallback.accent).toBe("#1d4ed8");
    expect(fallback.accent).toMatch(/^#[0-9a-f]{6}$/);
    expect(accentTheme(null).accent).toBe("#1d4ed8");
  });
});
