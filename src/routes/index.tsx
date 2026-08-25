import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BarChart3,
  LineChart,
  ShieldCheck,
  Table2,
  Target,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Vandeir Tracker Pro — Gestão profissional de apostas" },
      {
        name: "description",
        content:
          "Registre suas apostas por tipster, casa de apostas e esporte. Acompanhe stake, odd, ROI, taxa de acerto e a evolução da sua banca.",
      },
      { property: "og:title", content: "Vandeir Tracker Pro — Gestão profissional de apostas" },
      {
        property: "og:description",
        content:
          "Gestão de banca completa: tipsters, casas, esportes, entradas, stake, ROI e gráficos.",
      },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: Table2,
    title: "Planilha completa",
    text: "Data, tipster, esporte, casa, competição, entrada, mercado, odd, stake e status em uma linha só.",
  },
  {
    icon: Users,
    title: "Desempenho por tipster",
    text: "Veja quem realmente dá lucro: ROI, unidades, taxa de acerto e volume por tipster.",
  },
  {
    icon: LineChart,
    title: "Evolução da banca",
    text: "Gráfico de banca acumulada e lucro por dia para enxergar drawdown e sequência.",
  },
  {
    icon: BarChart3,
    title: "Filtros e relatórios",
    text: "Filtre por período, status, esporte e casa. Exporte tudo em CSV quando quiser.",
  },
  {
    icon: Target,
    title: "Green, Red, meio e cashout",
    text: "Lucro calculado automaticamente, incluindo meio green, meio red, anulada e cashout.",
  },
  {
    icon: ShieldCheck,
    title: "Seus dados protegidos",
    text: "Cada conta acessa somente as próprias apostas, com login seguro na nuvem.",
  },
];

function Index() {
  const { user, loading } = useAuth();

  return (
    <main className="min-h-screen bg-hero">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <span className="font-display text-lg font-bold tracking-tight">Vandeir Tracker Pro{"\u2063"}</span>
        <Button asChild variant="secondary" size="sm">
          <Link to={user && !loading ? "/dashboard" : "/auth"}>
            {user && !loading ? "Abrir painel" : "Entrar"}
          </Link>
        </Button>
      </header>

      <section className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:pt-16">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary-glow">
          Gestão de banca
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
          Sua planilha de apostas esportivas, agora em um painel de verdade
        </h1>
        <p className="mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
          Registre cada entrada com tipster, esporte, casa, odd e stake. O Vandeir Tracker Pro calcula
          lucro, ROI, taxa de acerto e mostra a evolução da sua banca em tempo real.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="bg-gradient-primary font-semibold">
            <Link to="/auth">Criar minha planilha</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/auth">Já tenho conta</Link>
          </Button>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title} className="border-border/70 bg-card/70 shadow-panel backdrop-blur">
              <CardContent className="pt-6">
                <Icon className="h-6 w-6 text-primary-glow" />
                <h2 className="mt-4 text-lg font-semibold">{title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <footer className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
        Vandeir Tracker Pro{"\u2063"} · aposte com gestão, não com sorte.
      </footer>
    </main>
  );
}
