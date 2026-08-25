import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import logoAsset from "@/assets/vandeir-logo.png.asset.json";
import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  LineChart,
  LogOut,
  Settings,
  TrendingUp,
  Users,
  Wallet,
  WalletCards,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAuth } from "@/lib/auth";

const items = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/bancas", label: "Bancas", icon: WalletCards },
  { to: "/financeiro", label: "Financeiro", icon: Wallet },
  { to: "/analise", label: "Análise Gráfica", icon: LineChart },
  { to: "/apostas", label: "Atualizar", icon: TrendingUp },
  { to: "/relatorios", label: "Relatórios", icon: ClipboardList },
  { to: "/tipsters", label: "Tipsters", icon: Users },
  { to: "/tutoriais", label: "Tutoriais", icon: BookOpen },
  { to: "/cadastros", label: "Perfil", icon: Settings },
] as const;

export function AppSidebar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const initial = (user?.email ?? "?").slice(0, 1).toUpperCase();

  return (
    <Sidebar
      collapsible="icon"
      className="app-sidebar border-r border-slate-200 bg-white text-slate-800 dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-100"
    >
      <SidebarHeader className="border-b border-slate-200 p-5 dark:border-zinc-800">
        <Link to="/dashboard" className="flex min-w-0 items-center gap-3">
          <img
            src={logoAsset.url}
            alt="Vandeir Tracker"
            className="h-10 w-10 shrink-0 rounded-full object-cover shadow-lg shadow-emerald-500/25"
          />
          <span className="min-w-0 group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-display text-base font-bold text-slate-950 dark:text-white">
              Vandeir Tracker{"\u2063"}
            </span>
            <span className="block truncate text-[10px] font-bold tracking-[0.16em] text-emerald-600 dark:text-emerald-300">
              GESTÃO DE APOSTAS
            </span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-3 py-4">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1.5">
              {items.map(({ to, label, icon: Icon }) => {
                const isActive = pathname === to;
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      asChild
                      tooltip={label}
                      className={`h-11 rounded-xl transition-colors font-medium ${
                        isActive
                          ? "bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white hover:brightness-110 hover:text-white shadow-lg shadow-emerald-500/20"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                      }`}
                    >
                      <Link to={to} className="flex items-center gap-3 px-3">
                        <Icon className="h-5 w-5" />
                        <span className="text-sm font-semibold">{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="space-y-3 border-t border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121214]">
        <div className="flex min-w-0 items-center gap-3 px-1 group-data-[collapsible=icon]:hidden">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700">
            {initial}
          </span>
          <span className="min-w-0 truncate text-xs font-medium text-slate-600 dark:text-zinc-300">
            {user?.email}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-10 w-full justify-start rounded-lg font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-zinc-300 dark:hover:bg-red-500/15 dark:hover:text-red-300"
          onClick={async () => {
            await signOut();
            navigate({ to: "/" });
          }}
        >
          <LogOut className="mr-2 h-4 w-4" />
          <span className="group-data-[collapsible=icon]:hidden">Sair</span>
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
