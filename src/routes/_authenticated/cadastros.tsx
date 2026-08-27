import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2, Settings, Wallet, Trophy, Building2, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TelegramCard } from "@/components/TelegramCard";
import { TelegramMonitor } from "@/components/TelegramMonitor";
import { DataQualityCard } from "@/components/DataQualityCard";
import { AvatarCard } from "@/components/AvatarCard";
import { ExtensionCard } from "@/components/ExtensionCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useDeleteLookup,
  useLookup,
  useProfile,
  useSaveLookup,
  useUpdateProfile,
  type LookupTable,
} from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/cadastros")({
  head: () => ({
    meta: [
      { title: "Perfil e Cadastros — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Gerencie casas de apostas, esportes, banca inicial e moeda.",
      },
    ],
  }),
  component: CadastrosPage,
});

function LookupCard({
  table,
  title,
  description,
  placeholder,
  icon: Icon,
}: {
  table: LookupTable;
  title: string;
  description: string;
  placeholder: string;
  icon: React.ElementType;
}) {
  const { data: rows = [] } = useLookup(table);
  const save = useSaveLookup(table);
  const remove = useDeleteLookup(table);
  const [name, setName] = useState("");

  return (
    <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl flex flex-col h-full">
      <CardHeader className="pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base font-bold text-slate-900">{title}</CardTitle>
            <CardDescription className="text-xs text-slate-500 mt-0.5">
              {description}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 flex-1 flex flex-col">
        <form
          className="flex gap-2 mb-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!name.trim()) return;
            try {
              await save.mutateAsync({ name: name.trim() });
              setName("");
              toast.success(`${title.slice(0, -1)} adicionado(a) com sucesso!`);
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          <Input
            placeholder={placeholder}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-400 h-10"
          />
          <Button type="submit" className="kt-primary h-10 w-10 px-0 shadow-sm">
            <Plus className="h-4 w-4" />
          </Button>
        </form>

        <div className="flex-1 overflow-y-auto min-h-[150px] max-h-[250px] pr-1 custom-scrollbar">
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/50">
            {rows.length === 0 && (
              <li className="px-4 py-4 text-sm text-slate-500 text-center italic">
                Nenhum item cadastrado.
              </li>
            )}
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between px-3 py-2 text-sm text-slate-700 font-medium hover:bg-white transition-colors group"
              >
                <span className="truncate pr-2">{row.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-slate-400 opacity-50 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all"
                  onClick={() => {
                    remove.mutate(row.id);
                    toast.success("Item removido com sucesso.");
                  }}
                  title="Excluir"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

function CadastrosPage() {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const [bankroll, setBankroll] = useState("");
  const [unitValue, setUnitValue] = useState("");
  const [currency, setCurrency] = useState("BRL");
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    if (!profile) return;
    setBankroll(String(profile.initial_bankroll));
    setUnitValue(String(profile.unit_value ?? 0));
    setCurrency(profile.currency);
    setDisplayName(profile.display_name ?? "");
  }, [profile]);

  return (
    <div className="kt-page space-y-6 p-4 sm:p-8 min-h-[calc(100vh-4rem)] rounded-xl">
      {/* Cabeçalho */}
      <div>
        <p className="kt-eyebrow">Minha conta</p>
        <div className="flex items-center gap-3 mb-1">
          <div className="p-2 bg-emerald-100 rounded-lg text-emerald-700">
            <Settings className="h-6 w-6" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Perfil e Cadastros</h1>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Configure suas informações pessoais, bancas, esportes e casas de apostas.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Coluna Esquerda: Perfil e Telegram */}
        <div className="space-y-6 lg:col-span-1">
          <AvatarCard />
          <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <User className="h-5 w-5 text-slate-500" />
                Dados Principais
              </CardTitle>
              <CardDescription className="text-slate-500 text-xs">
                A banca inicial serve como base para o cálculo de ROI.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <form
                className="space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  try {
                    await update.mutateAsync({
                      initial_bankroll: Number(bankroll) || 0,
                      unit_value: Number(unitValue) || 0,
                      currency,
                      display_name: displayName || null,
                    });
                    toast.success("Configurações salvas com sucesso!");
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                <div className="space-y-2">
                  <Label
                    htmlFor="display_name"
                    className="text-slate-700 font-medium text-xs uppercase tracking-wider"
                  >
                    Seu Nome
                  </Label>
                  <Input
                    id="display_name"
                    placeholder="Como quer ser chamado?"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label
                    htmlFor="bankroll"
                    className="text-slate-700 font-medium text-xs uppercase tracking-wider"
                  >
                    Banca Inicial
                  </Label>
                  <Input
                    id="bankroll"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={bankroll}
                    onChange={(event) => setBankroll(event.target.value)}
                    className="bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label
                    htmlFor="unit_value"
                    className="text-slate-700 font-medium text-xs uppercase tracking-wider"
                  >
                    Unidade
                  </Label>
                  <Input
                    id="unit_value"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={unitValue}
                    onChange={(event) => setUnitValue(event.target.value)}
                    className="bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-400"
                  />
                  <p className="text-xs text-slate-500">
                    Valor de 1 unidade (u). Todos os cálculos em unidades usam este valor.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-700 font-medium text-xs uppercase tracking-wider">
                    Moeda Padrão
                  </Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="bg-white border-slate-300 text-slate-900 focus:ring-slate-400">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      <SelectItem value="BRL">Real (R$)</SelectItem>
                      <SelectItem value="USD">Dólar (US$)</SelectItem>
                      <SelectItem value="EUR">Euro (€)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="pt-2">
                  <Button type="submit" className="kt-primary w-full font-bold shadow-sm h-11">
                    Salvar Alterações
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Card do Telegram mantido do seu código original */}
          <div className="kt-card bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <TelegramCard />
            <TelegramMonitor />
          </div>

          <ExtensionCard />

          <DataQualityCard />
        </div>

        {/* Coluna Direita: Listas Dinâmicas (Casas, Esportes, Bancas) */}
        <div className="lg:col-span-2 grid gap-6 sm:grid-cols-2">
          <LookupCard
            table="sports"
            title="Esportes"
            description="Exclua os que digitou errado ou adicione novos."
            placeholder="Ex.: Basquetebol"
            icon={Trophy}
          />
          <LookupCard
            table="bookmakers"
            title="Casas de Apostas"
            description="As plataformas onde você faz suas entradas."
            placeholder="Ex.: Bet365, Betano"
            icon={Building2}
          />
          <LookupCard
            table="bankrolls"
            title="Gestão de Bancas"
            description="Use no bot do Telegram com 'banca:' na foto."
            placeholder="Ex.: Banca Principal"
            icon={Wallet}
          />
        </div>
      </div>
    </div>
  );
}
