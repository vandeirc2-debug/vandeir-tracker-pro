import { useEffect, useState } from "react";
import {
  createFileRoute,
  Outlet,
  useNavigate,
  Link,
  useRouterState,
} from "@tanstack/react-router";

import { PanelLeft, LayoutDashboard, Plus, ReceiptText, Users, Settings } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "@/lib/theme";

export const Route = createFileRoute("/_authenticated")({
  component: AppLayout,
});

function AppLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  // Tela de revisão: o FAB global atrapalharia os cards de pendentes no mobile.
  const hideMobileFab = pathname.startsWith("/pendentes-hoje");


  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Carregando…
      </div>
    );
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex min-h-screen w-full max-w-full bg-[#f4f8f5] relative overflow-x-hidden pb-28 md:pb-0 dark:bg-[#09090b]">
        <ThemeToggle className="fixed right-4 top-4 z-40" />

        <button
          onClick={() => setCollapsed(!collapsed)}
          title="Alternar menu lateral"
          className={`hidden md:flex fixed top-24 z-50 h-9 w-6 items-center justify-center rounded-r-md bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-md transition-all duration-300 hover:brightness-110 focus:outline-none ${
            collapsed ? "left-0" : "left-64"
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className={collapsed ? "hidden" : "hidden md:block"}>
          <AppSidebar />
        </div>

        <div className="flex min-w-0 flex-1 flex-col w-full max-w-full">
          <main className="min-w-0 flex-1 px-3 sm:px-8 py-4 w-full max-w-full">
            <Outlet />
          </main>
        </div>

        {/* Ação principal acessível no mobile (oculta na central de resultados) */}
        {!hideMobileFab && (
          <Link
            to="/apostas"
            search={{ new: "1" } as never}
            title="Nova Aposta"
            className="md:hidden fixed bottom-20 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xl shadow-emerald-600/30 active:scale-95 transition-transform"
          >
            <Plus className="h-6 w-6" />
            <span className="sr-only">Nova Aposta</span>
          </Link>
        )}


        {/* Barra de Navegação Inferior Mobile */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 py-2 px-2 flex items-center justify-around z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] dark:border-zinc-800 dark:bg-[#121214]/95">
          <Link
            to="/dashboard"
            className="flex flex-col items-center justify-center flex-1 py-1 text-slate-400 hover:text-slate-900 [&.active]:text-blue-600 transition-colors"
          >
            <LayoutDashboard className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-medium tracking-tight">Dashboard</span>
          </Link>
          <Link
            to="/apostas"
            className="flex flex-col items-center justify-center flex-1 py-1 text-slate-400 hover:text-slate-900 [&.active]:text-blue-600 transition-colors"
          >
            <ReceiptText className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-medium tracking-tight">Apostas</span>
          </Link>
          <Link
            to="/tipsters"
            className="flex flex-col items-center justify-center flex-1 py-1 text-slate-400 hover:text-slate-900 [&.active]:text-blue-600 transition-colors"
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-medium tracking-tight">Tipsters</span>
          </Link>
          <Link
            to="/cadastros"
            className="flex flex-col items-center justify-center flex-1 py-1 text-slate-400 hover:text-slate-900 [&.active]:text-blue-600 transition-colors"
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10px] mt-1 font-medium tracking-tight">Perfil</span>
          </Link>
        </nav>
      </div>
    </SidebarProvider>
  );
}
