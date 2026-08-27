import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import {
  confirmExtensionBet,
  decodeImageDataUrl,
  ExtensionApiError,
  scanExtensionBet,
  toExtensionDraft,
  type ExtensionDbClient,
} from "./extension-bets.server";
import { findDuplicateReasons, insertBet, saoPauloDate } from "./bet-registration.server";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

/** Banco em memória mínimo (select/insert/update/delete + eq/is/limit/single). */
function makeDb() {
  const tables: Record<string, Row[]> = {
    bets: [],
    bet_ingestions: [],
    extension_bet_drafts: [],
    bookmakers: [],
    tipsters: [],
    sports: [],
    bankrolls: [],
  };
  let seq = 0;

  function from(table: string) {
    const rows = (tables[table] ??= []);
    const filters: { kind: "eq" | "is"; col: string; val?: unknown }[] = [];
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: Row | null = null;

    const match = (row: Row) =>
      filters.every((f) => (f.kind === "eq" ? row[f.col] === f.val : row[f.col] == null));

    const exec = () => {
      if (op === "insert") {
        seq += 1;
        const created = {
          id: randomUUID(),
          created_at: new Date().toISOString(),
          ...(payload ?? {}),
        };
        rows.push(created);
        return { data: [created], error: null };
      }
      if (op === "update") {
        const hits = rows.filter(match);
        hits.forEach((row) => Object.assign(row, payload ?? {}));
        return { data: hits, error: null };
      }
      if (op === "delete") {
        const hits = rows.filter(match);
        hits.forEach((row) => rows.splice(rows.indexOf(row), 1));
        return { data: hits, error: null };
      }
      return { data: rows.filter(match), error: null };
    };

    const chain: any = {
      select: () => chain,
      insert: (value: Row) => {
        op = "insert";
        payload = value;
        return chain;
      },
      update: (value: Row) => {
        op = "update";
        payload = value;
        return chain;
      },
      delete: () => {
        op = "delete";
        return chain;
      },
      eq: (col: string, val: unknown) => {
        filters.push({ kind: "eq", col, val });
        return chain;
      },
      is: (col: string) => {
        filters.push({ kind: "is", col });
        return chain;
      },
      limit: () => chain,
      maybeSingle: () => Promise.resolve({ data: exec().data[0] ?? null, error: null }),
      single: () => {
        const result = exec();
        return Promise.resolve({
          data: result.data[0] ?? null,
          error: result.data.length ? null : { message: "not found" },
        });
      },
      then: (resolve: any, reject: any) => Promise.resolve(exec()).then(resolve, reject),
    };
    return chain;
  }

  return { tables, admin: { from } as ExtensionDbClient };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const PNG = `data:image/png;base64,${Buffer.from("print-de-teste").toString("base64")}`;

const parsedBet = {
  date: null,
  bookmaker: "Bet365",
  tipster: "Vandeir",
  sport: "Futebol",
  entry: "Palmeiras x Flamengo",
  market: "Resultado Final",
  odds: 1.9,
  stake: 100,
};

const scanDeps = { parseImage: async () => parsedBet };

describe("decodeImageDataUrl", () => {
  it("aceita JPG, PNG e WebP", () => {
    for (const mime of ["image/jpeg", "image/jpg", "image/png", "image/webp"]) {
      const decoded = decodeImageDataUrl(
        `data:${mime};base64,${Buffer.from("x").toString("base64")}`,
      );
      expect(decoded.sha256).toHaveLength(64);
    }
  });

  it("recusa imagem inválida com 400", () => {
    expect(() => decodeImageDataUrl("nao-e-imagem")).toThrowError(
      expect.objectContaining({ status: 400 }) as never,
    );
    expect(() => decodeImageDataUrl("data:image/gif;base64,AAAA")).toThrowError(
      expect.objectContaining({ status: 400 }) as never,
    );
  });

  it("recusa imagem acima de 4 MB com 413", () => {
    const big = `data:image/png;base64,${Buffer.alloc(4 * 1024 * 1024 + 10).toString("base64")}`;
    expect(() => decodeImageDataUrl(big)).toThrowError(
      expect.objectContaining({ status: 413 }) as never,
    );
  });
});

describe("toExtensionDraft", () => {
  it("converte odds do parser para odd interno", () => {
    const draft = toExtensionDraft(parsedBet, "2026-08-27");
    expect(draft.odd).toBe(1.9);
    expect(draft.date).toBe("2026-08-27");
    expect(draft.bankroll).toBeNull();
  });
});

/** Configura a banca padrão do usuário na mesma fonte usada pelo sistema. */
function setDefaultBankroll(tables: Record<string, Row[]>, userId: string, name: string) {
  const id = randomUUID();
  (tables["bankrolls"] ??= []).push({ id, user_id: userId, name });
  (tables["telegram_prefs"] ??= []).push({ user_id: userId, last_bankroll_id: id });
  return id;
}

describe("scanExtensionBet", () => {
  it("começa em Banca padrão e ignora o fallback do Telegram", async () => {
    const { admin, tables } = makeDb();
    setDefaultBankroll(tables, "user-1", "Banca Principal");
    const result = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    expect(result.bet.bankroll).toBeNull();
    expect(tables["telegram_prefs"]![0]!["last_bankroll_id"]).toBeTruthy();
  });

  it("deixa a banca vazia quando o usuário não tem banca padrão", async () => {
    const { admin } = makeDb();
    const result = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    expect(result.bet.bankroll).toBeNull();
  });

  it("cria rascunho com hash e expiração de 30 minutos", async () => {
    const { admin, tables } = makeDb();
    const result = await scanExtensionBet(admin, "user-1", PNG, scanDeps);

    expect(result.draftId).toBeTruthy();
    expect(result.bet.odd).toBe(1.9);
    expect(result.duplicate).toBe(false);
    expect(tables["bets"]).toHaveLength(0);

    const draft = tables["extension_bet_drafts"]![0]!;
    expect(draft["image_sha256"]).toHaveLength(64);
    expect(draft["payload"]["image"]).toBeUndefined();
    const ttl = new Date(draft["expires_at"]).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(25 * 60_000);
    expect(ttl).toBeLessThanOrEqual(30 * 60_000);
  });

  it("devolve 422 quando a IA não consegue ler", async () => {
    const { admin } = makeDb();
    await expect(
      scanExtensionBet(admin, "user-1", PNG, {
        parseImage: async () => {
          throw new Error("Não consegui confirmar entrada, odd e stake nesta imagem.");
        },
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("devolve 429 no limite temporário da IA", async () => {
    const { admin } = makeDb();
    await expect(
      scanExtensionBet(admin, "user-1", PNG, {
        parseImage: async () => {
          throw new Error("O leitor de imagens atingiu o limite temporário (Rate Limit).");
        },
      }),
    ).rejects.toMatchObject({ status: 429 });
  });
});

const reviewedBet = {
  date: saoPauloDate(),
  bookmaker: "Bet365",
  tipster: "Vandeir",
  sport: "Futebol",
  entry: "Palmeiras x Flamengo",
  market: "Resultado Final",
  odd: 1.9,
  stake: 100,
  bankroll: null,
};

describe("confirmExtensionBet", () => {
  it("salva a aposta com source extension e registra a ingestão", async () => {
    const { admin, tables } = makeDb();
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);

    const result = await confirmExtensionBet(admin, "user-1", {
      draftId: scan.draftId,
      bet: reviewedBet,
    });

    expect(result.bet["id"]).toBeTruthy();
    const bet = tables["bets"]![0]!;
    expect(bet["source"]).toBe("extension");
    expect(bet["status"]).toBe("pendente");
    expect(bet["user_id"]).toBe("user-1");

    const ingestion = tables["bet_ingestions"]![0]!;
    expect(ingestion["source"]).toBe("extension");
    expect(ingestion["image_sha256"]).toBe(tables["extension_bet_drafts"]![0]!["image_sha256"]);
    expect(ingestion["bet_id"]).toBe(bet["id"]);
    expect(tables["extension_bet_drafts"]![0]!["status"]).toBe("confirmed");
  });

  it("salva bankroll_id null quando a extensão escolhe Banca padrão", async () => {
    const { admin, tables } = makeDb();
    setDefaultBankroll(tables, "user-1", "Banca Principal");
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);

    await confirmExtensionBet(admin, "user-1", {
      draftId: scan.draftId,
      bet: { ...reviewedBet, bankroll: null },
    });

    const bet = tables["bets"]![0]!;
    expect(bet["bankroll_id"]).toBeNull();
    expect(tables["bankrolls"]!.some((row) => row["name"] === "Banca padrão")).toBe(false);
  });

  it("preserva a banca editada manualmente no formulário", async () => {
    const { admin, tables } = makeDb();
    const defaultId = setDefaultBankroll(tables, "user-1", "Banca Principal");
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    expect(scan.bet.bankroll).toBeNull();

    await confirmExtensionBet(admin, "user-1", {
      draftId: scan.draftId,
      bet: { ...reviewedBet, bankroll: "Banca Reserva" },
    });

    const bet = tables["bets"]![0]!;
    const bankroll = tables["bankrolls"]!.find((row) => row["id"] === bet["bankroll_id"]);
    expect(bankroll?.["name"]).toBe("Banca Reserva");
    expect(bet["bankroll_id"]).not.toBe(defaultId);
  });

  it("recusa rascunho de outro usuário", async () => {
    const { admin } = makeDb();
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    await expect(
      confirmExtensionBet(admin, "user-2", { draftId: scan.draftId, bet: reviewedBet }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("recusa rascunho expirado", async () => {
    const { admin, tables } = makeDb();
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    tables["extension_bet_drafts"]![0]!["expires_at"] = new Date(Date.now() - 1000).toISOString();
    await expect(
      confirmExtensionBet(admin, "user-1", { draftId: scan.draftId, bet: reviewedBet }),
    ).rejects.toMatchObject({ status: 410 });
  });

  it("recusa dados inválidos no servidor", async () => {
    const { admin } = makeDb();
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    await expect(
      confirmExtensionBet(admin, "user-1", {
        draftId: scan.draftId,
        bet: { ...reviewedBet, odd: 0.5 },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("ignora campos internos enviados pelo cliente", async () => {
    const { admin, tables } = makeDb();
    const scan = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    await confirmExtensionBet(admin, "user-1", {
      draftId: scan.draftId,
      bet: { ...reviewedBet, user_id: "hacker", source: "app", status: "green", profit: 999 },
    });
    const bet = tables["bets"]![0]!;
    expect(bet["user_id"]).toBe("user-1");
    expect(bet["source"]).toBe("extension");
    expect(bet["status"]).toBe("pendente");
    expect(bet["profit"]).toBeUndefined();
  });

  it("retorna 409 POSSIBLE_DUPLICATE e aceita force", async () => {
    const { admin, tables } = makeDb();
    const first = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    await confirmExtensionBet(admin, "user-1", { draftId: first.draftId, bet: reviewedBet });

    const second = await scanExtensionBet(admin, "user-1", PNG, scanDeps);
    expect(second.duplicate).toBe(true);
    expect(second.duplicateReasons.length).toBeGreaterThan(0);

    const failure = await confirmExtensionBet(admin, "user-1", {
      draftId: second.draftId,
      bet: reviewedBet,
    }).catch((error: ExtensionApiError) => error);
    expect(failure).toBeInstanceOf(ExtensionApiError);
    expect((failure as ExtensionApiError).status).toBe(409);
    expect((failure as ExtensionApiError).code).toBe("POSSIBLE_DUPLICATE");
    expect((failure as ExtensionApiError).reasons?.length).toBeGreaterThan(0);
    expect(tables["bets"]).toHaveLength(1);

    await confirmExtensionBet(admin, "user-1", {
      draftId: second.draftId,
      bet: reviewedBet,
      force: true,
    });
    expect(tables["bets"]).toHaveLength(2);
    expect(tables["bet_ingestions"]).toHaveLength(2);
  });
});

describe("findDuplicateReasons", () => {
  it("mantém a detecção do Telegram por telegram_file_unique_id", async () => {
    const { admin, tables } = makeDb();
    tables["bets"]!.push({
      id: "bet-tg",
      user_id: "user-1",
      telegram_file_unique_id: "AgAC123",
      bet_date: saoPauloDate(),
      entry: "Outro jogo",
      odd: 2,
      stake: 50,
      bookmaker_id: null,
    });

    const reasons = await findDuplicateReasons(
      admin as never,
      "user-1",
      {
        date: saoPauloDate(),
        entry: "Jogo novo",
        market: null,
        odd: 1.5,
        stake: 10,
        bookmaker: null,
        tipster: null,
        sport: null,
        bankroll: null,
      },
      "AgAC123",
    );
    expect(reasons.some((reason) => reason.includes("mesma imagem"))).toBe(true);
  });
});

describe("fallback de banca do Telegram", () => {
  it("mantém last_bankroll_id como fallback ao registrar pelo Telegram", async () => {
    const { admin, tables } = makeDb();
    const defaultId = setDefaultBankroll(tables, "user-1", "Banca Principal");

    const result = await insertBet(
      admin as never,
      "user-1",
      { ...reviewedBet, bankroll: null },
      { source: "telegram", fallbacks: { bankrollId: defaultId } },
    );

    expect(result.ok).toBe(true);
    expect(tables["bets"]![0]!["bankroll_id"]).toBe(defaultId);
  });
});
