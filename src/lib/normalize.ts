// Espelha public.normalize_name() do banco: minúsculas, sem acento,
// sem pontuação/espaços e sem plural simples. Usado para impedir duplicidades
// no cadastro manual, CSV, Telegram e leitura por IA.
export function normalizeName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word))
    .join("");
}

export type Named = { id: string; name: string };

/** Encontra um cadastro equivalente (mesma chave normalizada). */
export function findEquivalent<T extends Named>(rows: T[], name: string): T | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;
  return rows.find((row) => normalizeName(row.name) === key);
}

export type DuplicateGroup<T extends Named> = {
  key: string;
  /** destino sugerido: o cadastro com mais apostas */
  target: T;
  /** origens sugeridas para mesclar no destino */
  sources: T[];
};

/** Agrupa cadastros equivalentes; usa a contagem de apostas para escolher o destino. */
export function duplicateGroups<T extends Named>(
  rows: T[],
  countOf: (row: T) => number,
): DuplicateGroup<T>[] {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = normalizeName(row.name);
    if (!key) continue;
    map.set(key, [...(map.get(key) ?? []), row]);
  }
  const groups: DuplicateGroup<T>[] = [];
  for (const [key, items] of map) {
    if (items.length < 2) continue;
    const ordered = [...items].sort((a, b) => {
      const diff = countOf(b) - countOf(a);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, "pt-BR");
    });
    groups.push({ key, target: ordered[0]!, sources: ordered.slice(1) });
  }
  return groups.sort((a, b) => a.target.name.localeCompare(b.target.name, "pt-BR"));
}
