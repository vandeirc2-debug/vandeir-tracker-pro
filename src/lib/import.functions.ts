import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeName } from "@/lib/normalize";
import { supabase } from "@/integrations/supabase/client";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { supabaseAdmin } from "@/integrations/supabase/client.server";



const betStatusMap: Record<string, "pendente" | "green" | "meio_green" | "red" | "meio_red" | "anulada" | "cashout"> = {
  "Pendente": "pendente",
  "Green": "green",
  "Meio Green": "meio_green",
  "Red": "red",
  "Meio Red": "meio_red",
  "Anulada": "anulada",
  "Cashout": "cashout",
  "Venceu": "green",
  "Perdeu": "red",
  "Devolvida": "anulada",
  "Reembolsada": "anulada",
  "Ganha": "green",
  "Perdida": "red",
  "Ganhou": "green",
  "Lost": "red",
  "Won": "green",
  "Void": "anulada",
  "Half Win": "meio_green",
  "Half Loss": "meio_red",
};




export const importBetsCsv = createServerFn({ method: "POST" })
  .middleware([attachSupabaseAuth])
  .validator((data: unknown) => z.object({
    rows: z.array(z.object({
      Data: z.string(),
      Tipster: z.string().optional(),
      Esporte: z.string().optional(),
      Casa: z.string().optional(),
      Competição: z.string().optional(),
      Entrada: z.string(),
      Mercado: z.string().optional(),
      Odd: z.string(),
      Stake: z.string(),
      Status: z.string(),
      Lucro: z.string(),
      Banca: z.string().optional(),
    })),
    userId: z.string(),
  }).parse(data))
  .handler(async ({ data }) => {
    const { rows, userId } = data;
    const results = { imported: 0, errors: [] as string[] };

    const getOrCreateLookup = async (table: "tipsters" | "sports" | "bookmakers" | "bankrolls", name: string) => {
      if (!name) return null;
      const normalizedName = name.trim();
      if (!normalizedName) return null;
      
      const { data: existing, error: findError } = await supabaseAdmin
        .from(table)
        .select("id, name")
        .eq("user_id", userId);

      if (findError) {
        console.error(`Error finding ${table}:`, findError);
        throw findError;
      }

      if (existing && existing.length > 0) {
        const rows = existing as { id: string; name: string }[];
        // Reaproveita cadastro equivalente (sem acento/plural/pontuação) para não duplicar.
        const key = normalizeName(normalizedName);
        const match =
          rows.find((e) => e.name === normalizedName) ??
          rows.find((e) => normalizeName(e.name) === key);
        if (match) return match.id;
      }

      const { data: created, error } = await supabaseAdmin
        .from(table)
        .insert({ name: normalizedName, user_id: userId } as any)
        .select("id")
        .single();
      
      if (error) {
        console.error(`Error creating ${table}:`, error);
        throw error;
      }
      if (!created) {
        throw new Error(`Falha ao criar entrada na tabela ${table}`);
      }
      return (created as { id: string }).id;
    };



    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      
      try {
        console.log(`Processando linha ${i + 2}:`, JSON.stringify(row));
        
        const tipsterId = row.Tipster ? await getOrCreateLookup("tipsters", row.Tipster) : null;
        const sportId = row.Esporte ? await getOrCreateLookup("sports", row.Esporte) : null;
        const bookmakerId = row.Casa ? await getOrCreateLookup("bookmakers", row.Casa) : null;
        const bankrollId = row.Banca ? await getOrCreateLookup("bankrolls", row.Banca) : null;

        const statusStr = row.Status?.trim();
        const status = betStatusMap[statusStr] || (statusStr ? statusStr.toLowerCase() : "pendente") as any;
        const parseCSVNumber = (val: any) => {
          if (val === undefined || val === null || val === "") return 0;
          const s = String(val).trim().replace(/[^\d.,-]/g, "").replace(",", ".");
          const n = parseFloat(s);
          return isNaN(n) ? 0 : n;
        };

        const odd = parseCSVNumber(row.Odd) || 1;
        const stake = parseCSVNumber(row.Stake);
        let profit = parseCSVNumber(row.Lucro);



        // Validar formato da data (YYYY-MM-DD)
        let betDate = row.Data;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(betDate)) {
           // Tenta converter DD/MM/YYYY para YYYY-MM-DD
           const parts = betDate.split(/[\/\-]/);
           if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
             if (parts[0].length === 4) { // YYYY-MM-DD
               betDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
             } else if (parts[2].length === 4) { // DD/MM/YYYY
               betDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
             }
           }

        }


        const payload = {
          user_id: userId,
          bet_date: betDate,
          tipster_id: tipsterId,
          sport_id: sportId,
          bookmaker_id: bookmakerId,
          bankroll_id: bankrollId,
          competition: row.Competição || null,
          entry: row.Entrada,
          market: row.Mercado || null,
          odd,
          stake,
          status,
          profit,
          source: "csv_import"
        };

        const { error } = await supabaseAdmin.from("bets").insert(payload as any);

        if (error) {
          console.error(`Erro do Supabase na linha ${i + 2}:`, error);
          throw new Error(`${error.code}: ${error.message}${error.details ? ` (${error.details})` : ""}`);
        }
        results.imported++;
      } catch (err) {
        const errorMessage = (err as Error).message;
        console.error(`Falha na linha ${i + 2}:`, errorMessage);
        results.errors.push(`Linha ${i + 2}: ${errorMessage}`);
      }
    }

    return results;
  });
