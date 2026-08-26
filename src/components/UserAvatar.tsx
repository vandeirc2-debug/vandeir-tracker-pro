import { useAuth } from "@/lib/auth";
import { useAvatarUrl, useProfile } from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * Avatar único do usuário autenticado: mostra a foto quando existir e,
 * caso contrário, mantém o fallback com a primeira letra do nome.
 */
export function UserAvatar({ className }: { className?: string }) {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: signedUrl } = useAvatarUrl(profile?.avatar_url);
  const displayName =
    profile?.display_name?.trim() || user?.email?.split("@")[0] || "Apostador";
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700",
        className,
      )}
    >
      {signedUrl ? (
        <img
          src={signedUrl}
          alt={displayName}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        initial
      )}
    </span>
  );
}
