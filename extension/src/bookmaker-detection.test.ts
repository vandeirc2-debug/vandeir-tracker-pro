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
/** Casa recém-cadastrada, ainda sem nenhum alias. */
const betano: LookupBookmaker = { id: "b5", name: "Betano", aliases: [] };
const bet365: LookupBookmaker = { id: "b6", name: "Bet365", aliases: [] };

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

  it("detecta Betano pelo hostname mesmo com título genérico", () => {
    expect(
      detectBookmaker([betano, esportiva], { hostname: "br.betano.com", title: "Criar Aposta" }),
    ).toMatchObject({ name: "Betano", source: "hostname-brand" });
  });

  it("detecta Bet365 em subdomínio", () => {
    expect(
      detectBookmaker([bet365, betano], { hostname: "sports.bet365.com", title: "Criar Aposta" }),
    ).toMatchObject({ name: "Bet365" });
  });

  it("usa casa recém-cadastrada sem alias e sem esperar o cache", () => {
    const nova: LookupBookmaker = { id: "b7", name: "Superbet", aliases: [] };
    expect(
      detectBookmaker([nova], { hostname: "superbet.bet.br", title: "Criar Aposta" }),
    ).toMatchObject({ name: "Superbet" });
  });

  it("detecta marca em metadados quando o host é desconhecido", () => {
    expect(
      detectBookmaker([betano], {
        hostname: "cdn.plataforma-x.com",
        title: "Criar Aposta",
        siteName: "Betano",
      }),
    ).toMatchObject({ name: "Betano" });
  });

  it("não preenche em página desconhecida", () => {
    expect(
      detectBookmaker([esportiva, betano], {
        hostname: "google.com",
        title: "Google",
        text: "resultados da busca",
      }),
    ).toBeNull();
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

  it("ignora palavras genéricas de aposta", () => {
    const casa: LookupBookmaker = { id: "b8", name: "Bet", aliases: [] };
    expect(detectBookmaker([casa], { hostname: "bet.qualquercoisa.com", title: "Bet" })).toBeNull();
  });
});
