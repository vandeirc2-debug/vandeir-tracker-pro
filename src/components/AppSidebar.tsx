import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import logoUrl from "@/assets/vandeir-logo.png";
import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  LineChart,
  LogOut,
  Plus,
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
import { useProfile } from "@/lib/queries";
import {
  SidebarGroupLabel,
} from "@/components/ui/sidebar";

const groups = [
  {
    label: "Operação",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/apostas", label: "Apostas", icon: TrendingUp },
      { to: "/bancas", label: "Bancas", icon: WalletCards },
      { to: "/financeiro", label: "Financeiro", icon: Wallet },
    ],
  },
  {
    label: "Inteligência",
    items: [
      { to: "/analise", label: "Análise Gráfica", icon: LineChart },
      { to: "/relatorios", label: "Relatórios", icon: ClipboardList },
      { to: "/tipsters", label: "Tipsters", icon: Users },
    ],
  },
  {
    label: "Configurações",
    items: [
      { to: "/cadastros", label: "Perfil", icon: Settings },
      { to: "/tutoriais", label: "Tutoriais", icon: BookOpen },
    ],
  },
] as const;

export function AppSidebar() {
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const displayName = profile?.display_name?.trim() || user?.email?.split("@")[0] || "Apostador";
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <Sidebar
      collapsible="icon"
      className="app-sidebar border-r border-slate-200 bg-white text-slate-800 dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-100"
    >
      <SidebarHeader className="border-b border-slate-200 p-5 dark:border-zinc-800">
        <Link to="/dashboard" className="flex min-w-0 items-center gap-3">
          <img
            src={logoUrl}
            alt="Vandeir Tracker Pro"
            className="h-10 w-10 shrink-0 rounded-full object-cover shadow-lg shadow-emerald-500/25"
          />
          <span className="min-w-0 group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-display text-base font-bold text-slate-950 dark:text-white">
              Vandeir Tracker Pro{"\u2063"}
            </span>
            <span className="block truncate text-[10px] font-bold tracking-[0.16em] text-emerald-600 dark:text-emerald-300">
              GESTÃO DE APOSTAS
            </span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-3 py-4">
        <div className="px-1 pb-3">
          <Button
            asChild
            className="h-11 w-full justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 font-semibold text-white shadow-lg shadow-emerald-500/20 hover:brightness-110"
          >
            <Link to="/apostas" search={{ new: "1" } as never} title="Nova Aposta">
              <Plus className="h-5 w-5" />
              <span className="group-data-[collapsible=icon]:hidden">Nova Aposta</span>
            </Link>
          </Button>
        </div>

        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-zinc-500">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="space-y-1.5">
                {group.items.map(({ to, label, icon: Icon }) => {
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
        ))}
      </SidebarContent>

      <SidebarFooter className="space-y-3 border-t border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#121214]">
        <div className="flex min-w-0 items-center gap-3 px-1 group-data-[collapsible=icon]:hidden">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700">
            {initial}
          </span>
          <span className="min-w-0 truncate">
            <span className="block truncate text-xs font-semibold text-slate-800 dark:text-zinc-100">
              {displayName}
            </span>
            <span className="block truncate text-[10px] text-slate-500 dark:text-zinc-400">
              {user?.email}
            </span>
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
