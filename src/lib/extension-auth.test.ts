import { describe, expect, it } from "vitest";
import {
  authenticateExtensionToken,
  createPairingCode,
  hashSecret,
  INVALID_CODE_MESSAGE,
  INVALID_SESSION_MESSAGE,
  normalizePairingCode,
  pairExtension,
  revokeExtensionSession,
  type ExtensionAdminClient,
} from "./extension-auth.server";

type CodeRow = { code_hash: string; user_id: string; expires_at: string; used_at: string | null };
type SessionRow = {
  id: string;
  user_id: string;
  token_hash: string;
  label: string | null;
  expires_at: string;
  revoked_at: string | null;
};

/** Banco em memória com o mínimo do contrato usado pelo módulo. */
function fakeAdmin() {
  const codes: CodeRow[] = [];
  const sessions: SessionRow[] = [];
  let seq = 0;

  const admin: ExtensionAdminClient = {
    from(table: string) {
      if (table === "extension_pairing_codes") {
        return {
          insert(row: Omit<CodeRow, "used_at">) {
            codes.push({ ...row, used_at: null });
            return Promise.resolve({ data: null, error: null });
          },
          update(patch: Partial<CodeRow>) {
            const chain = {
              eq: () => chain,
              is: () => {
                codes.forEach((row) => {
                  if (row.used_at === null) Object.assign(row, patch);
                });
                return Promise.resolve({ data: null, error: null });
              },
            };
            return chain;
          },
        };
      }
      return {
        insert(row: Omit<SessionRow, "id" | "revoked_at">) {
          seq += 1;
          sessions.push({ ...row, id: `session-${seq}`, revoked_at: null });
          return Promise.resolve({ data: null, error: null });
        },
        select() {
          let hash = "";
          const chain = {
            eq: (_col: string, value: string) => {
              hash = value;
              return chain;
            },
            maybeSingle: () =>
              Promise.resolve({
                data: sessions.find((row) => row.token_hash === hash) ?? null,
                error: null,
              }),
          };
          return chain;
        },
        update(patch: Partial<SessionRow>) {
          let id = "";
          const chain = {
            eq: (_col: string, value: string) => {
              id = value;
              return chain;
            },
            is: () => {
              const row = sessions.find((item) => item.id === id && item.revoked_at === null);
              if (row) Object.assign(row, patch);
              return Promise.resolve({ data: null, error: null });
            },
          };
          return chain;
        },
      };
    },
    rpc(_fn: string, args: Record<string, unknown>) {
      const row = codes.find(
        (item) =>
          item.code_hash === args["_code_hash"] &&
          item.used_at === null &&
          new Date(item.expires_at).getTime() > Date.now(),
      );
      if (!row) return Promise.resolve({ data: null, error: null });
      row.used_at = new Date().toISOString();
      return Promise.resolve({ data: row.user_id, error: null });
    },
  };

  return { admin, codes, sessions };
}

describe("normalizePairingCode", () => {
  it("aceita minúsculas e formatos sem hífen", () => {
    expect(normalizePairingCode("abcd2345")).toBe("ABCD-2345");
    expect(normalizePairingCode(" abcd-2345 ")).toBe("ABCD-2345");
  });

  it("rejeita tamanhos diferentes", () => {
    expect(normalizePairingCode("ABC")).toBe("");
  });
});

describe("createPairingCode", () => {
  it("gera código para o usuário autenticado e grava só o hash", async () => {
    const { admin, codes } = fakeAdmin();
    const { code, expiresAt } = await createPairingCode(admin, "user-1");

    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(codes).toHaveLength(1);
    expect(codes[0]!.code_hash).toBe(hashSecret(code));
    expect(codes[0]!.code_hash).not.toContain(code.replace("-", ""));
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());
  });
});

describe("pairExtension", () => {
  it("recusa código inválido", async () => {
    const { admin } = fakeAdmin();
    await expect(pairExtension(admin, "ZZZZ-9999")).rejects.toThrow(INVALID_CODE_MESSAGE);
  });

  it("recusa código expirado", async () => {
    const { admin, codes } = fakeAdmin();
    const { code } = await createPairingCode(admin, "user-1");
    codes[0]!.expires_at = new Date(Date.now() - 1000).toISOString();
    await expect(pairExtension(admin, code)).rejects.toThrow(INVALID_CODE_MESSAGE);
  });

  it("impede reutilização do mesmo código", async () => {
    const { admin, sessions } = fakeAdmin();
    const { code } = await createPairingCode(admin, "user-1");

    const paired = await pairExtension(admin, code, "Chrome do trabalho");
    expect(paired.token).toBeTruthy();
    expect(sessions[0]!.token_hash).toBe(hashSecret(paired.token));
    expect(sessions[0]!.label).toBe("Chrome do trabalho");

    await expect(pairExtension(admin, code)).rejects.toThrow(INVALID_CODE_MESSAGE);
  });
});

describe("authenticateExtensionToken", () => {
  it("valida o token e devolve o user_id", async () => {
    const { admin } = fakeAdmin();
    const { code } = await createPairingCode(admin, "user-42");
    const { token } = await pairExtension(admin, code);

    const session = await authenticateExtensionToken(admin, token);
    expect(session.userId).toBe("user-42");
  });

  it("recusa token ausente, desconhecido ou expirado", async () => {
    const { admin, sessions } = fakeAdmin();
    const { code } = await createPairingCode(admin, "user-1");
    const { token } = await pairExtension(admin, code);

    await expect(authenticateExtensionToken(admin, null)).rejects.toThrow(INVALID_SESSION_MESSAGE);
    await expect(authenticateExtensionToken(admin, "outro-token")).rejects.toThrow(
      INVALID_SESSION_MESSAGE,
    );

    sessions[0]!.expires_at = new Date(Date.now() - 1000).toISOString();
    await expect(authenticateExtensionToken(admin, token)).rejects.toThrow(INVALID_SESSION_MESSAGE);
  });
});

describe("revokeExtensionSession", () => {
  it("revoga a sessão e impede novo uso do token", async () => {
    const { admin } = fakeAdmin();
    const { code } = await createPairingCode(admin, "user-1");
    const { token } = await pairExtension(admin, code);

    const session = await authenticateExtensionToken(admin, token);
    await revokeExtensionSession(admin, session.sessionId);

    await expect(authenticateExtensionToken(admin, token)).rejects.toThrow(INVALID_SESSION_MESSAGE);
  });
});
