import { describe, expect, it } from "vitest";
import { spDate } from "./period";

describe("spDate — fuso America/Sao_Paulo", () => {
  it("02:30 UTC ainda é o dia anterior em São Paulo", () => {
    expect(spDate(0, new Date("2026-08-26T02:30:00Z"))).toBe("2026-08-25");
  });

  it("03:00 UTC já virou o dia em São Paulo", () => {
    expect(spDate(0, new Date("2026-08-26T03:00:00Z"))).toBe("2026-08-26");
  });

  it("23:59 UTC continua no mesmo dia em São Paulo", () => {
    expect(spDate(0, new Date("2026-08-26T23:59:59Z"))).toBe("2026-08-26");
  });

  it("virada de ano", () => {
    expect(spDate(0, new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-31");
  });

  it("aplica deslocamento de dias", () => {
    const base = new Date("2026-08-26T12:00:00Z");
    expect(spDate(1, base)).toBe("2026-08-27");
    expect(spDate(-1, base)).toBe("2026-08-25");
  });

  it("retorna sempre formato ISO literal", () => {
    expect(spDate(0, new Date("2026-03-01T05:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
