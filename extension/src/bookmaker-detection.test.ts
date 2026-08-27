import { describe, expect, it } from "vitest";
import { detectBookmaker, normalizeName, hostnameMatchesDomain } from "./bookmaker-detection";
import type { LookupBookmaker } from "./bookmaker-detection";

const esportiva: LookupBookmaker = {
  id: "b1",
  name: "Esportiva",
  aliases: [
    { value: "ESPORTIVAVIP", kind: "label" },
    { value: "esportivabet.com", kind: "domain" },
  ],
};
const pitaco: LookupBookmaker = {
  id: "b2",
  name: "Pitaco",
  aliases: [{ value: "Rei do Pitaco", kind: "label" }],
};
const generic: LookupBookmaker = { id: "b3", name: "Manual", aliases: [] };

describe("normalizeName", () => {
  it("remove acento, pontuação e plural simples", () => {
    expect(normalizeName("Rei do Pitaco")).toBe("reidopitaco");
    expect(normalizeName("Apostas")).toBe("aposta");
  });
});

describe("hostnameMatchesDomain", () => {
  it("aceita domínio exato e subdomínio", () => {
    expect(hostnameMatchesDomain("www.esportivabet.com", "esportivabet.com")).toBe(true);
    expect(hostnameMatchesDomain("app.esportivabet.com", "esportivabet.com")).toBe(true);
  });
  it("rejeita domínio parecido", () => {
    expect(hostnameMatchesDomain("naoesportivabet.com", "esportivabet.com")).toBe(false);
  });
});

describe("detectBookmaker", () => {
  it("detecta pelo domínio da aba", () => {
    expect(
      detectBookmaker([esportiva, pitaco], { hostname: "www.esportivabet.com", title: "Bet" }),
    ).toMatchObject({ name: "Esportiva", source: "domain" });
  });

  it("detecta apelido no título", () => {
    expect(
      detectBookmaker([esportiva, pitaco], {
        hostname: "site.desconhecido.com",
        title: "ESPORTIVAVIP | Apostas",
      }),
    ).toMatchObject({ name: "Esportiva", source: "alias" });
  });

  it("detecta nome canônico no título", () => {
    expect(detectBookmaker([pitaco], { hostname: null, title: "Pitaco - esportes" })).toMatchObject(
      { name: "Pitaco", source: "canonical-name" },
    );
  });

  it("retorna null sem correspondência", () => {
    expect(detectBookmaker([esportiva], { hostname: "google.com", title: "Google" })).toBeNull();
  });

  it("nunca sugere nome genérico", () => {
    expect(detectBookmaker([generic], { hostname: null, title: "Manual" })).toBeNull();
  });

  it("retorna null em apelido ambíguo", () => {
    const other: LookupBookmaker = {
      id: "b4",
      name: "Outra",
      aliases: [{ value: "ESPORTIVAVIP", kind: "label" }],
    };
    expect(
      detectBookmaker([esportiva, other], { hostname: null, title: "ESPORTIVAVIP" }),
    ).toBeNull();
  });
});
