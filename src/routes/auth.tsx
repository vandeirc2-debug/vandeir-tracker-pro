import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "@/lib/theme";
import vtLogo from "@/assets/vt-logo.jpg.asset.json";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Vandeir Tracker Pro" },
      {
        name: "description",
        content:
          "Acesse o Vandeir Tracker Pro para centralizar apostas, acompanhar sua banca e analisar resultados.",
      },
      { property: "og:title", content: "Entrar — Vandeir Tracker Pro" },
      {
        property: "og:description",
        content: "Painel de gestão de apostas: banca, resultados e análises em um só lugar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const bars = [28, 42, 34, 56, 48, 64, 52, 78, 70, 92];

function AuthPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [keepSigned, setKeepSigned] = useState(true);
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

  async function forgotPassword() {
    if (!email) {
      toast.error("Informe seu e-mail para receber o link de redefinição.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) toast.error(error.message);
    else toast.success("Enviamos um link de redefinição para o seu e-mail.");
  }

  async function google() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) toast.error("Não foi possível entrar com o Google.");
    else if (!result.redirected) navigate({ to: "/dashboard" });
  }

  return (
    <main className="min-h-screen w-full bg-slate-100 dark:bg-[#070b14]">
      <div className="mx-auto grid min-h-screen w-full max-w-[1600px] lg:grid-cols-[58%_minmax(0,1fr)]">
        {/* Coluna esportiva */}
        <section className="relative hidden flex-col justify-between overflow-hidden bg-[#081228] px-14 py-14 text-white lg:flex xl:px-20">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,#081228_0%,#0b2340_55%,#06251d_100%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(16,185,129,.22),transparent_26rem),radial-gradient(circle_at_12%_78%,rgba(37,99,235,.24),transparent_24rem)]" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] [background-size:56px_56px]" />

          <div className="relative flex items-center gap-3">
            <img
              src={vtLogo.url}
              alt="Vandeir Tracker Pro"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-white/25"
            />
            <span className="text-xl font-bold tracking-tight">Vandeir Tracker Pro</span>
          </div>

          <div className="relative max-w-xl">
            <p className="text-[11px] font-extrabold tracking-[0.2em] text-emerald-300">
              GESTÃO INTELIGENTE DE APOSTAS
            </p>
            <h1 className="mt-5 text-5xl font-extrabold leading-[1.02] tracking-[-0.04em] xl:text-6xl">
              Todo palpite
              <br />
              merece uma
              <br />
              <span className="text-emerald-400">estratégia.</span>
            </h1>
            <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
              Centralize apostas, acompanhe sua banca e transforme cada resultado em decisões
              melhores.
            </p>
          </div>

          <div className="relative grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[10px] font-extrabold tracking-[0.14em] text-slate-300">
                <span>JOGO EM ANÁLISE</span>
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> AO VIVO
                </span>
              </div>
              <p className="mt-4 text-lg font-bold">
                Flamengo <span className="text-emerald-300">1</span> —{" "}
                <span className="text-emerald-300">0</span> Palmeiras
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ["Casa", "1.84"],
                  ["Empate", "3.40"],
                  ["Fora", "4.10"],
                ].map(([label, odd]) => (
                  <div key={label} className="rounded-xl bg-white/[0.07] px-2 py-2">
                    <p className="text-[10px] text-slate-300">{label}</p>
                    <p className="text-sm font-bold">{odd}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md">
              <p className="text-[10px] font-extrabold tracking-[0.14em] text-slate-300">
                RESULTADO MENSAL
              </p>
              <p className="mt-2 text-2xl font-extrabold text-emerald-300">+ R$ 1.248</p>
              <div className="mt-5 flex h-24 items-end gap-1.5">
                {bars.map((height, index) => (
                  <span
                    key={index}
                    style={{ height: `${height}%` }}
                    className="flex-1 rounded-t bg-gradient-to-t from-emerald-500/40 to-emerald-300"
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Coluna do formulário */}
        <section className="relative flex items-center justify-center bg-white px-5 py-12 sm:px-10 dark:bg-[#0d1220]">
          <ThemeToggle className="absolute right-5 top-5 z-20 rounded-full" />
          <div className="w-full max-w-[400px]">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <img
                src={vtLogo.url}
                alt="Vandeir Tracker Pro"
                className="h-11 w-11 shrink-0 rounded-full object-cover"
              />
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Vandeir Tracker Pro
              </span>
            </div>

            <Tabs defaultValue="entrar">
              <TabsList className="mb-7 h-auto w-full justify-start gap-6 rounded-none border-b border-slate-200 bg-transparent p-0 dark:border-white/10">
                <TabsTrigger
                  value="entrar"
                  className="rounded-none border-b-2 border-transparent px-1 pb-2 text-xs font-bold data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-600 data-[state=active]:shadow-none dark:data-[state=active]:text-emerald-300"
                >
                  Entrar
                </TabsTrigger>
                <TabsTrigger
                  value="criar"
                  className="rounded-none border-b-2 border-transparent px-1 pb-2 text-xs font-bold data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-600 data-[state=active]:shadow-none dark:data-[state=active]:text-emerald-300"
                >
                  Criar acesso
                </TabsTrigger>
              </TabsList>

              <TabsContent value="entrar">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Seu painel esportivo
                </span>
                <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Bem-vindo de volta
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Entre para acompanhar sua estratégia, banca e resultados em um só lugar.
                </p>

                <form className="mt-7 space-y-5" onSubmit={signIn}>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      E-mail
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      required
                      placeholder="voce@email.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-white text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor="password"
                      className="text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      Senha
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      required
                      placeholder="Digite sua senha"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-white text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <Checkbox
                        checked={keepSigned}
                        onCheckedChange={(value) => setKeepSigned(value === true)}
                        className="data-[state=checked]:border-emerald-500 data-[state=checked]:bg-emerald-500"
                      />
                      Manter conectado
                    </label>
                    <button
                      type="button"
                      onClick={forgotPassword}
                      className="text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-300"
                    >
                      Esqueci minha senha
                    </button>
                  </div>

                  <Button
                    type="submit"
                    disabled={busy}
                    className="h-12 w-full rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500"
                  >
                    {busy ? "Entrando…" : "Acessar o painel"}
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </form>

                <div className="my-6 flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /> ou continue com{" "}
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={google}
                  className="h-12 w-full rounded-xl border-slate-200 bg-white text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  Continuar com Google
                </Button>

                <p className="mt-7 text-center text-xs text-slate-500 dark:text-slate-400">
                  Ainda não tem uma conta?{" "}
                  <span className="font-bold text-emerald-600 dark:text-emerald-300">
                    Criar acesso
                  </span>{" "}
                  na aba acima.
                </p>
              </TabsContent>

              <TabsContent value="criar">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Comece agora
                </span>
                <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Criar acesso
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Crie sua conta e comece a organizar sua banca hoje.
                </p>
                <form className="mt-7 space-y-5" onSubmit={signUp}>
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Nome
                    </Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-white text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor="email-new"
                      className="text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      E-mail
                    </Label>
                    <Input
                      id="email-new"
                      type="email"
                      required
                      placeholder="voce@email.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-white text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor="password-new"
                      className="text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      Senha
                    </Label>
                    <Input
                      id="password-new"
                      type="password"
                      minLength={6}
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-white text-sm shadow-sm dark:border-white/10 dark:bg-white/5"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="h-12 w-full rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500"
                  >
                    {busy ? "Criando…" : "Criar acesso"}
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Seus dados ficam protegidos na
              sua conta.
              <Link to="/" className="ml-1 font-semibold hover:underline">
                Início
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
