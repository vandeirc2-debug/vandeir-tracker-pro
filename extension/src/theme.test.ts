import { describe, expect, it } from "vitest";
import { applyTheme, resolveTheme, THEME_OPTIONS } from "./theme";

describe("resolveTheme", () => {
  it("sistema escuro + escolha Claro = claro", () => {
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("sistema claro + escolha Escuro = escuro", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("modo Sistema acompanha a preferência do sistema", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("oferece as três opções", () => {
    expect(THEME_OPTIONS.map((o) => o.value)).toEqual(["system", "light", "dark"]);
  });
});

describe("applyTheme", () => {
  it("escreve data-theme e color-scheme no elemento", () => {
    const el = {
      attrs: {} as Record<string, string>,
      style: { colorScheme: "" },
    } as unknown as HTMLElement & {
      attrs: Record<string, string>;
    };
    (el as unknown as { setAttribute: (k: string, v: string) => void }).setAttribute = (k, v) => {
      (el as unknown as { attrs: Record<string, string> }).attrs[k] = v;
    };
    applyTheme("light", el);
    expect((el as unknown as { attrs: Record<string, string> }).attrs["data-theme"]).toBe("light");
    expect(el.style.colorScheme).toBe("light");
  });
});
