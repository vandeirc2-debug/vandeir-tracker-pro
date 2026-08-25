import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, ChevronRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "@/lib/theme";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Vandeir Tracker" },
      { name: "description", content: "Acesse o Vandeir Tracker para acompanhar suas apostas." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate({ to: "/dashboard" });
  }, [user, navigate]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast.error(error.message);
      } else {
        navigate({ to: "/dashboard" });
      }
    } catch (e) {
      toast.error("Ocorreu um erro ao entrar.");
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) {
        toast.error(error.message);
      } else {
        toast.success("Conta criada! Verifique seu e-mail se a confirmação for exigida.");
      }
    } catch (e) {
      toast.error("Ocorreu um erro ao criar conta.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) toast.error("Não foi possível entrar com o Google.");
    else if (!result.redirected) navigate({ to: "/dashboard" });
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f5f9f6] text-[#062d20] dark:bg-[#001b13] dark:text-white">
      <ThemeToggle className="absolute right-5 top-5 z-20 rounded-full border-emerald-500 bg-white dark:bg-[#03271c]" />
      <div className="absolute inset-y-0 left-0 hidden w-[68%] bg-[radial-gradient(circle_at_15%_55%,rgba(0,225,128,.28),transparent_24rem),radial-gradient(circle_at_76%_35%,rgba(177,244,0,.22),transparent_20rem),linear-gradient(120deg,#032d20_0%,#075332_47%,#093923_100%)] lg:block" />
      <div className="absolute -left-24 bottom-[-12rem] hidden h-[38rem] w-[38rem] rounded-full border border-emerald-200/20 lg:block" />
      <div className="relative mx-auto grid min-h-screen max-w-[1560px] lg:grid-cols-[minmax(0,1fr)_440px]">
        <section className="relative hidden flex-col justify-between px-14 py-16 text-white lg:flex xl:px-28">
          <Link to="/" className="flex items-center gap-3 self-start">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-emerald-300 to-lime-300 font-bold text-emerald-950 shadow-xl shadow-black/20">
              KT
            </span>
            <span>
              <strong className="block text-lg tracking-tight">Vandeir Tracker{"\u2063"}</strong>
              <span className="text-[10px] font-extrabold tracking-[0.18em] text-emerald-300">
                GESTÃO DE APOSTAS
              </span>
            </span>
          </Link>
          <div className="max-w-xl pb-8">
            <p className="text-[11px] font-extrabold tracking-[0.16em] text-emerald-300">
              ÁREA EXCLUSIVA
            </p>
            <h1 className="mt-4 text-6xl font-extrabold leading-[0.98] tracking-[-0.055em] xl:text-7xl">
              SEU
              <br />
              DESEMPENHO.
              <br />
              <span className="bg-gradient-to-r from-emerald-300 via-lime-300 to-lime-100 bg-clip-text text-transparent">
                SEU CONTROLE.
              </span>
            </h1>
            <p className="mt-6 max-w-md text-sm leading-6 text-emerald-50/85">
              Acompanhe cada decisão, organize seu saldo e transforme o seu histórico em análises
              claras.
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              {["Gestão de apostas", "Automação inteligente", "Análises completas"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-emerald-100/30 bg-emerald-950/25 px-4 py-2 text-xs font-semibold backdrop-blur"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="flex items-center justify-center px-5 py-12 sm:px-8 lg:px-0">
          <div className="w-full max-w-[352px] space-y-3">
            <div className="mb-7 flex items-center gap-3 lg:hidden">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-lime-300 font-bold text-emerald-950">
                KT
              </span>
              <span>
                <strong className="block">Vandeir Tracker{"\u2063"}</strong>
                <span className="text-[10px] font-extrabold tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
                  GESTÃO DE APOSTAS
                </span>
              </span>
            </div>
            <Card className="kt-card border bg-white/95 shadow-2xl shadow-emerald-950/10 dark:bg-[#03271c]/95">
              <CardContent className="p-6">
                <Tabs defaultValue="entrar">
                  <TabsList className="h-auto w-full justify-start gap-5 rounded-none border-b border-emerald-900/15 bg-transparent p-0">
                    <TabsTrigger
                      value="entrar"
                      className="rounded-none border-b-2 border-transparent px-2 pb-2 text-xs data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300"
                    >
                      Entrar
                    </TabsTrigger>
                    <TabsTrigger
                      value="criar"
                      className="rounded-none border-b-2 border-transparent px-2 pb-2 text-xs data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300"
                    >
                      Criar conta
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="entrar" className="mt-5">
                    <p className="kt-eyebrow">Acesso seguro</p>
                    <h2 className="mt-1 text-2xl font-bold text-slate-900">
                      Entre no Vandeir Tracker.{"\u2063"}
                    </h2>
                    <form className="mt-4 space-y-3" onSubmit={signIn}>
                      <div className="space-y-1">
                        <Label htmlFor="email" className="kt-eyebrow">
                          E-mail
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          required
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          className="border-emerald-900/30 bg-emerald-50/40"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="password" className="kt-eyebrow">
                          Senha
                        </Label>
                        <Input
                          id="password"
                          type="password"
                          required
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          className="border-emerald-900/30 bg-emerald-50/40"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={busy}
                        className="kt-primary mt-2 w-full font-extrabold"
                      >
                        Entrar <ChevronRight />
                      </Button>
                    </form>
                    <div className="my-4 flex items-center gap-3 text-[10px] text-slate-400">
                      <span className="h-px flex-1 bg-emerald-900/15" /> ou{" "}
                      <span className="h-px flex-1 bg-emerald-900/15" />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={google}
                      className="kt-outline w-full font-bold"
                    >
                      Continuar com Google
                    </Button>
                  </TabsContent>
                  <TabsContent value="criar" className="mt-5">
                    <p className="kt-eyebrow">Comece agora</p>
                    <h2 className="mt-1 text-2xl font-bold text-slate-900">Crie sua conta.</h2>
                    <form className="mt-4 space-y-3" onSubmit={signUp}>
                      <div className="space-y-1">
                        <Label htmlFor="name" className="kt-eyebrow">
                          Nome
                        </Label>
                        <Input
                          id="name"
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          className="border-emerald-900/30 bg-emerald-50/40"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="email-new" className="kt-eyebrow">
                          E-mail
                        </Label>
                        <Input
                          id="email-new"
                          type="email"
                          required
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          className="border-emerald-900/30 bg-emerald-50/40"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="password-new" className="kt-eyebrow">
                          Senha
                        </Label>
                        <Input
                          id="password-new"
                          type="password"
                          minLength={6}
                          required
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          className="border-emerald-900/30 bg-emerald-50/40"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={busy}
                        className="kt-primary mt-2 w-full font-extrabold"
                      >
                        Criar conta <ChevronRight />
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
            <Card className="kt-gradient-panel border shadow-xl shadow-emerald-950/10">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-extrabold tracking-[0.15em]">PLANO DISPONÍVEL</p>
                  <span className="rounded-full bg-emerald-950/15 px-2 py-1 text-[9px] font-extrabold">
                    ACESSO COMPLETO
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-extrabold leading-tight">
                  Seu centro de controle para apostar com método.
                </h3>
                <p className="mt-2 text-xs leading-5">
                  Tudo que precisa para registrar entradas, controlar saldo e analisar o seu
                  desempenho.
                </p>
                <ul className="mt-4 space-y-1.5 text-xs font-semibold">
                  <li className="flex gap-2">
                    <Check className="h-4 w-4" /> Gestão de apostas e resultados
                  </li>
                  <li className="flex gap-2">
                    <Check className="h-4 w-4" /> Controle financeiro por casa
                  </li>
                  <li className="flex gap-2">
                    <Check className="h-4 w-4" /> Relatórios e análises completas
                  </li>
                </ul>
              </CardContent>
            </Card>
            <p className="flex items-center justify-center gap-1 text-center text-[10px] text-slate-500">
              <ShieldCheck className="h-3 w-3 text-emerald-600" /> Seus dados ficam protegidos na
              sua conta.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
