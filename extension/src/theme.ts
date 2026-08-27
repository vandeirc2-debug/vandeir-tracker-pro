import type { ThemePreference } from "./types";

export type ResolvedTheme = "light" | "dark";

export const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Sistema" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
];

/** Preferência + estado do sistema => tema efetivo (função pura, testável). */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return systemPrefersDark ? "dark" : "light";
}

export function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/** Aplica o tema no <html> via data-theme (e color-scheme para controles nativos). */
export function applyTheme(theme: ResolvedTheme, root?: HTMLElement | null): void {
  const element = root ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!element) return;
  element.setAttribute("data-theme", theme);
  element.style.colorScheme = theme;
}
