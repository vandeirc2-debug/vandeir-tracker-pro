import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { normalizeName } from "@/lib/normalize";
import { DEFAULT_BOOKMAKERS, DEFAULT_SPORTS, type Bet, type NamedRow } from "@/lib/bets";

export type LookupTable = "tipsters" | "bookmakers" | "sports" | "bankrolls";

export type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  initial_bankroll: number;
  unit_value: number;
  currency: string;
};

export type FinancialTransactionKind = "deposito" | "saque" | "ajuste";

export type FinancialTransaction = {
  id: string;
  bookmaker_id: string;
  kind: FinancialTransactionKind;
  amount: number;
  description: string | null;
  transaction_date: string;
  created_at: string;
};

export function useProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url, initial_bankroll, unit_value, currency")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      if (data) return data as Profile;

      // New profile creation
      const { data: inserted, error: insertError } = await supabase
        .from("profiles")
        .insert({
          id: user!.id,
          display_name: (user!.user_metadata?.["full_name"] as string) ?? user!.email,
        })
        .select("id, display_name, avatar_url, initial_bankroll, unit_value, currency")
        .single();

      if (insertError) throw insertError;

      // Seed default sports and bookmakers for new users only once
      await Promise.allSettled([
        supabase.from("sports").insert(DEFAULT_SPORTS.map((name) => ({ name, user_id: user!.id }))),
        supabase
          .from("bookmakers")
          .insert(DEFAULT_BOOKMAKERS.map((name) => ({ name, user_id: user!.id }))),
      ]);

      return inserted as Profile;
    },
  });
}

export function useUpdateProfile() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Partial<Profile>) => {
      const { error } = await supabase.from("profiles").update(values).eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
}

/** URL assinada da foto de perfil (bucket privado "avatars"). */
export function useAvatarUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["avatar-url", path],
    enabled: !!path,
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.storage
        .from("avatars")
        .createSignedUrl(path!, 60 * 60 * 4);
      if (error) throw error;
      return data?.signedUrl ?? null;
    },
  });
}

export function useUploadAvatar() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${user!.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: path })
        .eq("id", user!.id);
      if (error) throw error;
      return path;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["avatar-url"] });
    },
  });
}

export function useRemoveAvatar() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (path: string | null) => {
      if (path) await supabase.storage.from("avatars").remove([path]);
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["avatar-url"] });
    },
  });
}

export function useLookup(table: LookupTable) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [table, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<NamedRow[]> => {
      const { data, error } = await supabase
        .from(table)
        .select("id, name")
        .eq("user_id", user!.id)
        .order("name");

      if (error) throw error;
      return (data ?? []) as NamedRow[];
    },
  });
}

/** Busca cadastro equivalente (mesma chave normalizada) do usuário. */
async function findEquivalentRow(table: LookupTable, userId: string, name: string) {
  const { data, error } = await supabase.from(table).select("id, name").eq("user_id", userId);
  if (error) throw error;
  const key = normalizeName(name);
  return ((data ?? []) as NamedRow[]).find((row) => normalizeName(row.name) === key);
}

export function useSaveLookup(table: LookupTable) {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: { id?: string; name: string; notes?: string | null }) => {
      const clean = values.name.trim();
      if (!clean) throw new Error("Informe um nome.");
      const equivalent = await findEquivalentRow(table, user!.id, clean);
      if (equivalent && equivalent.id !== values.id) {
        throw new Error(`Já existe um cadastro equivalente: "${equivalent.name}".`);
      }
      const extra = table === "tipsters" ? { notes: values.notes ?? null } : {};
      if (values.id) {
        const { error } = await supabase
          .from(table)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .update({ name: clean, ...extra } as any)
          .eq("id", values.id);
        if (error) throw error;
        return;
      }

      const { error } = await supabase.from(table).insert({
        name: clean,
        user_id: user!.id,

        ...extra,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [table] }),
  });
}

export function useDeleteLookup(table: LookupTable) {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [table] });
      qc.invalidateQueries({ queryKey: ["bets"] });
    },
  });
}

export function useCreateLookup(table: LookupTable) {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<string | null> => {
      const clean = name.trim();
      if (!clean) return null;
      // Reaproveita cadastro equivalente em vez de criar duplicado.
      const equivalent = await findEquivalentRow(table, user!.id, clean);
      if (equivalent) return equivalent.id;
      const { data, error } = await supabase
        .from(table)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .insert({ name: clean, user_id: user!.id } as any)
        .select("id")
        .single();
      if (error) throw error;
      return data?.id ?? null;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [table] }),
  });
}

export type MergeAuditRow = {
  id: string;
  entity: string;
  source_name: string;
  target_name: string;
  bets_moved: number;
  created_at: string;
};

export function useMergeAudit() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["merge_audit", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<MergeAuditRow[]> => {
      const { data, error } = await supabase
        .from("merge_audit")
        .select("id, entity, source_name, target_name, bets_moved, created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as MergeAuditRow[];
    },
  });
}

/** Mescla dois cadastros equivalentes, movendo as apostas para o destino. */
export function useMergeLookup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { entity: LookupTable; sourceId: string; targetId: string }) => {
      const { data, error } = await supabase.rpc("merge_lookup_entity", {
        _entity: input.entity,
        _source: input.sourceId,
        _target: input.targetId,
      });
      if (error) throw error;
      return (data ?? 0) as number;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: [vars.entity] });
      qc.invalidateQueries({ queryKey: ["bets"] });
      qc.invalidateQueries({ queryKey: ["merge_audit"] });
      qc.invalidateQueries({ queryKey: ["financial_transactions"] });
    },
  });
}

/** Atualiza o status de várias apostas de uma vez. */
export function useBulkUpdateBets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { ids: string[]; status: Bet["status"] }) => {
      const { error } = await supabase
        .from("bets")
        .update({ status: input.status })
        .in("id", input.ids);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bets"] }),
  });
}

export function useBulkDeleteBets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from("bets").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bets"] }),
  });
}

export type TelegramLink = {
  id: string;
  code: string;
  chat_id: number | null;
  linked_at: string | null;
  expires_at: string | null;
};

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    { length: 8 },
    () => alphabet[Math.floor(Math.random() * alphabet.length)],
  ).join("");
}

/** Códigos de vínculo valem 30 minutos. */
function linkExpiry() {
  return new Date(Date.now() + 30 * 60 * 1000).toISOString();
}

export function useTelegramLink() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["telegram_link", user?.id],
    enabled: !!user,
    refetchInterval: 15000,
    queryFn: async (): Promise<TelegramLink> => {
      const { data, error } = await supabase
        .from("telegram_links")
        .select("id, code, chat_id, linked_at, expires_at")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      if (data) return data as TelegramLink;
      const created = await supabase
        .from("telegram_links")
        .insert({ user_id: user!.id, code: randomCode(), expires_at: linkExpiry() })
        .select("id, code, chat_id, linked_at, expires_at")
        .single();
      if (created.error) throw created.error;
      return created.data as TelegramLink;
    },
  });
}

export function useTelegramActions() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["telegram_link"] });

  const regenerate = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("telegram_links")
        .update({ code: randomCode(), chat_id: null, linked_at: null, expires_at: linkExpiry() })
        .eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const unlink = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("telegram_links")
        .update({ chat_id: null, linked_at: null })
        .eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  return { regenerate, unlink };
}

export function useTelegramWebhookReconnect() {
  const { session } = useAuth();

  return useMutation({
    mutationFn: async () => {
      const token = session?.access_token;
      if (!token) throw new Error("Sua sessão expirou. Entre novamente.");

      const response = await fetch("/api/telegram/reconnect", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const text = await response.text();
      let payload: { error?: string; webhookUrl?: string; silent?: boolean };
      try {
        payload = JSON.parse(text) as { error?: string; webhookUrl?: string; silent?: boolean };
      } catch {
        throw new Error(
          "O servidor não conseguiu atualizar o bot. Confira as variáveis do Vercel.",
        );
      }
      if (!response.ok) {
        const error = new Error(payload.error ?? "Não consegui atualizar o bot.");
        if (payload.silent) (error as any).silent = true;
        throw error;
      }
      return payload.webhookUrl;
    },
  });
}

const BET_FIELDS =
  "id, bet_date, tipster_id, bookmaker_id, sport_id, bankroll_id, competition, entry, market, odd, stake, status, profit, notes, created_at";

export function useBets() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["bets", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Bet[]> => {
      const { data, error } = await supabase
        .from("bets")
        .select(BET_FIELDS)
        .order("bet_date", { ascending: false })
        .order("created_at", { ascending: false })
        // limite explícito: evita truncar o histórico no padrão de 1000 linhas
        .range(0, 49999);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        ...row,
        odd: Number(row.odd),
        stake: Number(row.stake),
        profit: Number(row.profit),
      })) as Bet[];
    },
  });
}

export type BetInput = Omit<Bet, "id" | "created_at"> & { id?: string | undefined };

export function useSaveBet() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: BetInput) => {
      const { id, ...rest } = values;
      if (id) {
        const { error } = await supabase.from("bets").update(rest).eq("id", id);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from("bets").insert({ ...rest, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bets"] }),
  });
}

export function useDeleteBet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bets"] }),
  });
}

export function useFinancialTransactions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["financial_transactions", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<FinancialTransaction[]> => {
      const { data, error } = await supabase
        .from("financial_transactions")
        .select("id, bookmaker_id, kind, amount, description, transaction_date, created_at")
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        ...row,
        amount: Number(row.amount),
      })) as FinancialTransaction[];
    },
  });
}

export function useSaveFinancialTransaction() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Omit<FinancialTransaction, "id" | "created_at">) => {
      const { error } = await supabase
        .from("financial_transactions")
        .insert({ ...values, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["financial_transactions"] }),
  });
}

export type TelegramPrefs = {
  max_open_bets: number;
  max_stake: number;
  max_daily_loss: number;
  max_red_streak: number;
  max_house_exposure: number;
  alerts_muted_until: string | null;
};

/** Limites de risco do usuário (mesma fonte usada pelos alertas do bot). */
export function useTelegramPrefs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["telegram_prefs", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<TelegramPrefs | null> => {
      const { data, error } = await supabase
        .from("telegram_prefs")
        .select(
          "max_open_bets, max_stake, max_daily_loss, max_red_streak, max_house_exposure, alerts_muted_until",
        )
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        max_open_bets: Number(data.max_open_bets ?? 0),
        max_stake: Number(data.max_stake ?? 0),
        max_daily_loss: Number(data.max_daily_loss ?? 0),
        max_red_streak: Number(data.max_red_streak ?? 0),
        max_house_exposure: Number(data.max_house_exposure ?? 0),
        alerts_muted_until: data.alerts_muted_until ?? null,
      };
    },
  });
}

export type ExtensionSessionRow = {
  id: string;
  label: string | null;
  created_at: string;
  expires_at: string;
};

/** Sessões ativas da extensão Chrome (sem expor códigos de pareamento). */
export function useExtensionSessions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["extension_sessions", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<ExtensionSessionRow[]> => {
      const { data, error } = await supabase
        .from("extension_sessions")
        .select("id, label, created_at, expires_at")
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ExtensionSessionRow[];
    },
  });
}

export type TelegramJob = {
  id: string;
  status: string;
  caption: string | null;
  error: string | null;
  bet_id: string | null;
  file_id: string | null;
  created_at: string;
  updated_at: string;
};

export function useTelegramJobs(limit = 30) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["telegram_jobs", user?.id, limit],
    enabled: !!user,
    refetchInterval: 20000,
    queryFn: async (): Promise<TelegramJob[]> => {
      const { data, error } = await supabase
        .from("telegram_jobs")
        .select("id, status, caption, error, bet_id, file_id, created_at, updated_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as TelegramJob[];
    },
  });
}

export function useTelegramJobRetry() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (jobId: string) => {
      const token = session?.access_token;
      if (!token) throw new Error("Sua sessão expirou. Entre novamente.");
      const response = await fetch("/api/telegram/retry", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Não consegui reprocessar a print.");
      return true;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["telegram_jobs"] });
      qc.invalidateQueries({ queryKey: ["bets"] });
    },
  });
}
